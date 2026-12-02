import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ConvertOptions, OutputFormat } from '../core/contracts/options.ts';
import type { ConversionProgress, ConversionReport, OutputKind } from '../core/contracts/report.ts';
import { pushSample } from '../ui/eta.ts';
import type { PageSample } from '../ui/eta.ts';
import type { WorkerError, WorkerRequest, WorkerResponse } from '../worker/protocol.ts';

export type JobStatus = 'queued' | 'running' | 'done' | 'error' | 'cancelled';

export interface JobOutput {
  readonly kind: OutputKind;
  readonly url: string;
  readonly fileName: string;
  readonly size: number;
  /** 打包下载和复制 Markdown 要读内容，留着 Blob 本身；对象 URL 本来就引用着它，不多占内存 */
  readonly blob: Blob;
}

export interface JobResult {
  readonly outputs: readonly JobOutput[];
  readonly report: ConversionReport;
}

export interface Job {
  readonly id: string;
  readonly file: File;
  /** 提交时用的设置；界面据此决定要不要提供"按当前设置重转"和"只要文字"重试 */
  readonly options: ConvertOptions;
  readonly status: JobStatus;
  /** 运行中已发出取消请求，等 Worker 中止落定（用于防连点） */
  readonly cancelling?: boolean;
  readonly progress: ConversionProgress;
  /** 第一条进度到达的时间；排队中的任务还没有 */
  readonly startedAt?: number;
  readonly finishedAt?: number;
  /** 逐页阶段的采样点，估算剩余时间用 */
  readonly samples: readonly PageSample[];
  /** 已经 OCR 过的页数：扫描页占大头时提示里要解释为什么慢 */
  readonly ocrPages: number;
  readonly result?: JobResult;
  readonly error?: WorkerError;
}

interface PendingTask {
  readonly id: string;
  readonly file: File;
  readonly options: ConvertOptions;
}

const INITIAL_PROGRESS: ConversionProgress = { stage: 'queued', fraction: 0, key: 'queued' };
const FAILED_PROGRESS: ConversionProgress = { stage: 'failed', fraction: 0, key: 'failed' };
const CANCELLED_PROGRESS: ConversionProgress = {
  stage: 'cancelled',
  fraction: 0,
  key: 'cancelled',
};

function assetBase(): string {
  const base = new URL(import.meta.env.BASE_URL, location.href).href;
  return base.endsWith('/') ? base : `${base}/`;
}

let seq = 0;
const nextId = (): string => `job-${Date.now().toString(36)}-${seq++}`;

/** 某个 PDF 任务是否属于指定工具页（both 同时显示在 Word 和 Markdown 页） */
export function matchesPdfOutput(
  jobOutput: OutputFormat,
  output: Exclude<OutputFormat, 'both'>,
): boolean {
  return jobOutput === output || (output !== 'images' && jobOutput === 'both');
}

function applyProgress(job: Job, progress: ConversionProgress, at: number): Job {
  return {
    ...job,
    status: 'running',
    progress,
    startedAt: job.startedAt ?? at,
    samples:
      (progress.stage === 'extracting' || progress.stage === 'rendering') &&
      progress.pageIndex !== undefined
        ? pushSample(job.samples, progress.pageIndex, at)
        : job.samples,
    // 每个需要识别的页面进入 ocr 阶段时恰好发一条进度
    ocrPages: job.ocrPages + (progress.stage === 'ocr' ? 1 : 0),
  };
}

/** 新建或重试时的初始状态 */
function fresh(job: Job, options: ConvertOptions): Job {
  return {
    ...job,
    options,
    status: 'queued',
    cancelling: false,
    progress: INITIAL_PROGRESS,
    startedAt: undefined,
    finishedAt: undefined,
    samples: [],
    ocrPages: 0,
    result: undefined,
    error: undefined,
  };
}

function revokeJob(job: Job | undefined): void {
  if (job?.result === undefined) return;
  for (const o of job.result.outputs) URL.revokeObjectURL(o.url);
}

export function useConversionQueue() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const jobsRef = useRef(jobs);
  jobsRef.current = jobs;
  const workerRef = useRef<Worker | null>(null);
  const unmountedRef = useRef(false);
  /** 前端串行派发队列：一次只把队头读进内存传给 Worker，避免多份大 PDF 预读占爆内存 */
  const pendingRef = useRef<PendingTask[]>([]);
  const activeIdRef = useRef<string | null>(null);
  /** 正在读文件或已发取消的任务：arrayBuffer 返回后检查，避免取消竞态被丢弃 */
  const cancelledRef = useRef(new Set<string>());

  const patch = useCallback((id: string, updater: (job: Job) => Job): void => {
    setJobs((prev) => prev.map((job) => (job.id === id ? updater(job) : job)));
  }, []);

  const fail = useCallback(
    (id: string, error: WorkerError): void => {
      patch(id, (job) => ({
        ...job,
        status: error.code === 'cancelled' ? 'cancelled' : 'error',
        cancelling: false,
        // 失败时留下走到哪一页、共几页：反馈链接要带上；界面对失败任务不再读这几个字段
        progress:
          error.code === 'cancelled'
            ? CANCELLED_PROGRESS
            : {
                ...FAILED_PROGRESS,
                pageIndex: job.progress.pageIndex,
                totalPages: job.progress.totalPages,
                documentPages: job.progress.documentPages,
              },
        finishedAt: Date.now(),
        error,
      }));
    },
    [patch],
  );

  const pumpRef = useRef<() => void>(() => undefined);

  const ensureWorker = useCallback((): Worker => {
    if (workerRef.current !== null) return workerRef.current;
    const worker = new Worker(new URL('../worker/conversion.worker.ts', import.meta.url), {
      type: 'module',
      name: 'local-pdf-conversion',
    });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      // pdf.js 的 worker 模块在 Worker 上下文里会自己往主线程发一条 ready 握手，跳过
      if (message.type !== 'progress' && message.type !== 'done' && message.type !== 'error')
        return;
      if (message.type === 'progress') {
        const at = Date.now();
        patch(message.jobId, (job) => applyProgress(job, message.progress, at));
        return;
      }
      if (activeIdRef.current === message.jobId) activeIdRef.current = null;
      cancelledRef.current.delete(message.jobId);
      if (message.type === 'done') {
        if (unmountedRef.current || !jobsRef.current.some((job) => job.id === message.jobId)) {
          pumpRef.current();
          return;
        }
        const outputs: JobOutput[] = message.outputs.map((o) => ({
          kind: o.kind,
          url: URL.createObjectURL(o.blob),
          fileName: o.fileName,
          size: o.blob.size,
          blob: o.blob,
        }));
        patch(message.jobId, (job) => ({
          ...job,
          status: 'done',
          cancelling: false,
          progress: { stage: 'completed', fraction: 1, key: 'completed' },
          finishedAt: Date.now(),
          result: { outputs, report: message.report },
        }));
        pumpRef.current();
        return;
      }
      fail(message.jobId, message.error);
      pumpRef.current();
    };
    worker.onerror = (event) => {
      // Worker 整个崩了（多半是内存耗尽）：当前执行中的任务标失败，后续排队任务由新 Worker 继续
      event.preventDefault();
      const detail = event.message || 'worker crashed';
      const crashedId = activeIdRef.current;
      activeIdRef.current = null;
      if (crashedId !== null) cancelledRef.current.delete(crashedId);
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      setJobs((prev) =>
        prev.map((job) =>
          job.id === crashedId || job.status === 'running'
            ? {
                ...job,
                status: 'error',
                cancelling: false,
                progress: {
                  ...FAILED_PROGRESS,
                  pageIndex: job.progress.pageIndex,
                  totalPages: job.progress.totalPages,
                  documentPages: job.progress.documentPages,
                },
                finishedAt: Date.now(),
                error: { code: 'worker-crashed', detail },
              }
            : job,
        ),
      );
      pumpRef.current();
    };
    workerRef.current = worker;
    return worker;
  }, [fail, patch]);

  const pump = useCallback((): void => {
    if (unmountedRef.current || activeIdRef.current !== null) return;
    let next: PendingTask | undefined;
    while (pendingRef.current.length > 0) {
      const candidate = pendingRef.current.shift()!;
      if (cancelledRef.current.delete(candidate.id)) continue;
      next = candidate;
      break;
    }
    if (next === undefined) return;
    const task = next;
    activeIdRef.current = task.id;
    patch(task.id, (job) => ({
      ...job,
      status: 'running',
      startedAt: job.startedAt ?? Date.now(),
    }));
    ensureWorker();
    void task.file
      .arrayBuffer()
      .then((buffer) => {
        if (unmountedRef.current) return;
        if (cancelledRef.current.delete(task.id)) {
          if (activeIdRef.current === task.id) activeIdRef.current = null;
          fail(task.id, { code: 'cancelled' });
          pumpRef.current();
          return;
        }
        if (activeIdRef.current !== task.id) return;
        const targetWorker = workerRef.current ?? ensureWorker();
        const request: WorkerRequest = {
          type: 'convert',
          jobId: task.id,
          buffer,
          fileName: task.file.name,
          options: task.options,
          assetBase: assetBase(),
        };
        targetWorker.postMessage(request, [buffer]);
      })
      .catch((error: unknown) => {
        if (unmountedRef.current) return;
        const wasCancelled = cancelledRef.current.delete(task.id);
        if (activeIdRef.current === task.id) activeIdRef.current = null;
        fail(
          task.id,
          wasCancelled
            ? { code: 'cancelled' }
            : {
                code: 'unknown',
                detail: error instanceof Error ? error.message : 'read-file',
              },
        );
        pumpRef.current();
      });
  }, [ensureWorker, fail, patch]);
  pumpRef.current = pump;

  const enqueue = useCallback(
    (files: readonly File[], options: ConvertOptions): void => {
      const created: Job[] = files.map((file) =>
        fresh(
          {
            id: nextId(),
            file,
            options,
            status: 'queued',
            progress: INITIAL_PROGRESS,
            samples: [],
            ocrPages: 0,
          },
          options,
        ),
      );
      setJobs((prev) => [...created, ...prev]);
      for (const job of created) {
        pendingRef.current.push({ id: job.id, file: job.file, options });
      }
      pump();
    },
    [pump],
  );

  const cancel = useCallback(
    (id: string): void => {
      const pendingIndex = pendingRef.current.findIndex((task) => task.id === id);
      if (pendingIndex >= 0) {
        // 还没开始读文件的排队项：直接本地撤掉并立即反馈「已取消」
        pendingRef.current.splice(pendingIndex, 1);
        cancelledRef.current.delete(id);
        fail(id, { code: 'cancelled' });
        return;
      }
      if (activeIdRef.current === id) {
        cancelledRef.current.add(id);
        patch(id, (job) => (job.status === 'running' ? { ...job, cancelling: true } : job));
        workerRef.current?.postMessage({ type: 'cancel', jobId: id } satisfies WorkerRequest);
      }
    },
    [fail, patch],
  );

  const retry = useCallback(
    (id: string, options: ConvertOptions): void => {
      const job = jobsRef.current.find((j) => j.id === id);
      if (job === undefined) return;
      revokeJob(job);
      cancelledRef.current.delete(id);
      pendingRef.current = pendingRef.current.filter((task) => task.id !== id);
      patch(id, (j) => fresh(j, options));
      pendingRef.current.push({ id, file: job.file, options });
      pump();
    },
    [patch, pump],
  );

  const remove = useCallback((id: string): void => {
    const target = jobsRef.current.find((job) => job.id === id);
    revokeJob(target);
    cancelledRef.current.delete(id);
    pendingRef.current = pendingRef.current.filter((task) => task.id !== id);
    setJobs((prev) => prev.filter((job) => job.id !== id));
  }, []);

  const clearFinished = useCallback((output?: Exclude<OutputFormat, 'both'>): void => {
    const isFinished = (job: Job): boolean =>
      job.status !== 'running' &&
      job.status !== 'queued' &&
      (output === undefined || matchesPdfOutput(job.options.output, output));
    for (const job of jobsRef.current) {
      if (isFinished(job)) revokeJob(job);
    }
    setJobs((prev) => prev.filter((job) => !isFinished(job)));
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      pendingRef.current = [];
      activeIdRef.current = null;
      cancelledRef.current.clear();
      workerRef.current?.terminate();
      workerRef.current = null;
      for (const job of jobsRef.current) revokeJob(job);
    };
  }, []);

  return useMemo(
    () => ({ jobs, enqueue, cancel, retry, remove, clearFinished, warmUp: ensureWorker }),
    [cancel, clearFinished, enqueue, ensureWorker, jobs, remove, retry],
  );
}
