import { useCallback, useEffect, useRef, useState } from 'react';
import type { ImageNote, ProcessResult } from '../core/image/compress.ts';
import { canvasToTransferSource, decodeWithImage } from '../core/image/dom-decode.ts';
import { limitPlan, outputName, planResize } from '../core/image/plan.ts';
import type { EncodeFormat, ImageJobOptions } from '../core/image/plan.ts';
import { displaySize, sniffImage } from '../core/image/sniff.ts';
import type { ImageHeader } from '../core/image/sniff.ts';
import { renderSvg, svgIntrinsicSize } from '../core/image/svg.ts';
import { relativePathOf } from '../ui/files.ts';
import {
  BitmapTransferError,
  ImageJobError,
  processInWorker,
  supportsBitmapTransfer,
} from '../ui/image-client.ts';
import type { ImageFailure } from '../worker/image-protocol.ts';

export type ImageStatus = 'ready' | 'processing' | 'done' | 'kept' | 'skipped' | 'failed';

export interface ImageItemResult {
  readonly blob: Blob;
  readonly url: string;
  readonly name: string;
  readonly format: EncodeFormat;
  readonly width: number;
  readonly height: number;
  readonly kept: boolean;
  readonly notes: readonly ImageNote[];
}

export interface ImageItem {
  readonly id: string;
  readonly file: File;
  /** 文件夹里的相对路径，单独选的文件为空串 */
  readonly path: string;
  readonly url: string;
  readonly header: ImageHeader | null;
  /** 浏览器能不能直接显示（缩略图和对比用） */
  readonly previewable: boolean;
  readonly width?: number;
  readonly height?: number;
  readonly status: ImageStatus;
  readonly result?: ImageItemResult;
  readonly error?: ImageFailure;
  readonly detail?: string;
}

/** 失败了值得再试一次的：内存不够、Worker 崩了、编码失败、没见过的错误；读不了的格式重试也没用 */
export const retryable = (error: ImageFailure | undefined): boolean =>
  error === 'memory' || error === 'crashed' || error === 'unknown' || error === 'encode';

export const isSvgItem = (item: ImageItem): boolean =>
  item.header?.format === 'svg' ||
  item.file.type === 'image/svg+xml' ||
  /\.svg$/i.test(item.file.name);

/** 加图或改设置后稍等一下再开始：连着拖几批、连着点几下设置时只处理一遍 */
const AUTO_START_MS = 300;
/** 嗅探结果合并刷新间隔：拖入几百张图时把 N 次全列表重渲染合并为几次 */
const SNIFF_FLUSH_MS = 50;
const SNIFF_INITIAL_BYTES = 64 * 1024;
const SNIFF_EXPANDED_BYTES = 512 * 1024;

let seq = 0;

const revoke = (item: ImageItem): void => {
  URL.revokeObjectURL(item.url);
  if (item.result !== undefined) URL.revokeObjectURL(item.result.url);
};

/** 优先只读前 64 KB；仅当 JPEG 头部 EXIF/ICC 很大缺 SOF、或 GIF 前 64 KB 还没见到第二帧时扩到 512 KB */
async function sniffFileHeader(file: File): Promise<ImageHeader> {
  const first = await file.slice(0, SNIFF_INITIAL_BYTES).arrayBuffer();
  const header = sniffImage(new Uint8Array(first));
  const needsMore =
    (header.format === 'jpeg' && (header.width === undefined || header.height === undefined)) ||
    (header.format === 'gif' && !header.animated);
  if (needsMore && file.size > SNIFF_INITIAL_BYTES) {
    const expanded = await file.slice(0, SNIFF_EXPANDED_BYTES).arrayBuffer();
    return sniffImage(new Uint8Array(expanded));
  }
  return header;
}

function applyHeader(item: ImageItem, header: ImageHeader): ImageItem {
  const shown = displaySize(header);
  return {
    ...item,
    header,
    width: item.width ?? shown?.width,
    height: item.height ?? shown?.height,
    ...(header.animated && item.status === 'ready'
      ? { status: 'skipped' as const, error: 'animated' as const }
      : {}),
  };
}

interface Options {
  readonly prefix: string;
  /** 这一批的处理参数；变了就作废已有结果、按新参数重做 */
  readonly job: ImageJobOptions;
  readonly maxPixels: number;
  /** 最多同时处理几张；内存由 Worker 池按像素预算兜底 */
  readonly lanes: number;
}

/**
 * 图片工具的一批图：加进来就自动在 Worker 里处理（按顺序取，最多同时 lanes 张）；处理参数变了，已有结果作废并重做。
 * 「停止」之后不再自动开始，直到加图、改设置或「继续」。
 * 设置每改一次代数加一，上一轮还没写回的结果按代数丢弃，不会把旧设置的结果写到新列表里。
 */
export function useImageBatch({ prefix, job, maxPixels, lanes }: Options) {
  const [items, setItems] = useState<ImageItem[]>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const generation = useRef(0);
  /** 清空代数：clear() 时加一，立刻中止上一批还在排队读文件头的嗅探链 */
  const clearGen = useRef(0);
  const sniffing = useRef<Promise<void>>(Promise.resolve());
  const sniffCache = useRef(new Map<string, ImageHeader>());
  const sniffInflight = useRef(new Map<string, Promise<ImageHeader | null>>());
  const pendingHeaders = useRef(new Map<string, ImageHeader>());
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountedRef = useRef(false);
  const jobRef = useRef(job);
  jobRef.current = job;
  const jobKey = JSON.stringify(job);

  const patch = useCallback((id: string, fn: (item: ImageItem) => ImageItem) => {
    setItems((prev) => prev.map((item) => (item.id === id ? fn(item) : item)));
  }, []);

  const flushSniffed = useCallback((): void => {
    if (flushTimer.current !== null) {
      clearTimeout(flushTimer.current);
      flushTimer.current = null;
    }
    if (pendingHeaders.current.size === 0) return;
    const batch = new Map(pendingHeaders.current);
    pendingHeaders.current.clear();
    setItems((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        const header = batch.get(item.id);
        if (header === undefined) return item;
        changed = true;
        return applyHeader(item, header);
      });
      return changed ? next : prev;
    });
  }, []);

  const scheduleFlush = useCallback((): void => {
    if (flushTimer.current !== null) return;
    flushTimer.current = setTimeout(flushSniffed, SNIFF_FLUSH_MS);
  }, [flushSniffed]);

  const sniffItem = useCallback(async (id: string, file: File): Promise<ImageHeader | null> => {
    const cached = sniffCache.current.get(id);
    if (cached !== undefined) return cached;
    const existing = sniffInflight.current.get(id);
    if (existing !== undefined) return existing;
    const promise = sniffFileHeader(file)
      .then((header) => {
        sniffCache.current.set(id, header);
        return header;
      })
      .catch(() => null)
      .finally(() => {
        sniffInflight.current.delete(id);
      });
    sniffInflight.current.set(id, promise);
    return promise;
  }, []);

  /** 正在跑的这一轮作废，已有结果放回待处理（读不了的格式不用重来） */
  const invalidate = useCallback(() => {
    generation.current++;
    controller.current?.abort();
    for (const item of itemsRef.current) {
      if (item.status === 'ready' || item.status === 'skipped') continue;
      if (item.status === 'failed' && !retryable(item.error)) continue;
      if (item.result !== undefined) URL.revokeObjectURL(item.result.url);
    }
    setItems((prev) =>
      prev.map((item) => {
        if (item.status === 'ready' || item.status === 'skipped') return item;
        if (item.status === 'failed' && !retryable(item.error)) return item;
        return { ...item, status: 'ready', result: undefined, error: undefined, detail: undefined };
      }),
    );
  }, []);

  // 处理参数变了（第一次渲染不算）：作废结果、取消暂停
  const lastJob = useRef(jobKey);
  useEffect(() => {
    if (lastJob.current === jobKey) return;
    lastJob.current = jobKey;
    invalidate();
    setPaused(false);
  }, [invalidate, jobKey]);

  const add = useCallback(
    (files: readonly File[]): void => {
      if (files.length === 0) return;
      const created: ImageItem[] = files.map((file) => ({
        id: `${prefix}-${seq++}`,
        file,
        path: relativePathOf(file),
        url: URL.createObjectURL(file),
        header: null,
        previewable: true,
        status: 'ready',
      }));
      setItems((prev) => [...prev, ...created]);
      setPaused(false);
      // 只读文件头：格式、尺寸、是不是动图，列表里先显示出来。
      // 一张接一张读，几百张一起拖进来时不会同时占几百 MB 内存；结果按 ~50 ms 合并刷新。
      const token = clearGen.current;
      for (const item of created) {
        sniffing.current = sniffing.current.then(async () => {
          if (unmountedRef.current || clearGen.current !== token) return;
          if (!itemsRef.current.some((each) => each.id === item.id)) return;
          const header = await sniffItem(item.id, item.file);
          if (header === null || unmountedRef.current || clearGen.current !== token) return;
          pendingHeaders.current.set(item.id, header);
          scheduleFlush();
        });
      }
    },
    [prefix, scheduleFlush, sniffItem],
  );

  const remove = useCallback((id: string): void => {
    const target = itemsRef.current.find((item) => item.id === id);
    if (target !== undefined) revoke(target);
    sniffCache.current.delete(id);
    pendingHeaders.current.delete(id);
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clear = useCallback((): void => {
    generation.current++;
    clearGen.current++;
    controller.current?.abort();
    if (flushTimer.current !== null) {
      clearTimeout(flushTimer.current);
      flushTimer.current = null;
    }
    pendingHeaders.current.clear();
    sniffCache.current.clear();
    sniffInflight.current.clear();
    sniffing.current = Promise.resolve();
    for (const item of itemsRef.current) revoke(item);
    setItems([]);
    setPaused(false);
  }, []);

  const retry = useCallback(
    (id: string): void => {
      patch(id, (current) => ({
        ...current,
        status: 'ready',
        error: undefined,
        detail: undefined,
      }));
      setPaused(false);
    },
    [patch],
  );

  const stop = useCallback((): void => {
    setPaused(true);
    controller.current?.abort();
  }, []);

  const resume = useCallback((): void => setPaused(false), []);

  /** 处理一张：入池前先完成快速 64 KB 头嗅探以拿到准确像素预算；SVG 在主线程光栅化；Worker 解不了时用 <img> 兜底 */
  const processOne = useCallback(
    async (
      item: ImageItem,
      options: ImageJobOptions,
      signal: AbortSignal,
    ): Promise<{ readonly result: ProcessResult; readonly header: ImageHeader | null }> => {
      let header = item.header ?? sniffCache.current.get(item.id) ?? null;
      if (header === null) {
        header = await sniffItem(item.id, item.file);
        if (signal.aborted) throw new DOMException('cancelled', 'AbortError');
      }
      if (header?.animated) throw new ImageJobError('animated', 'animated');
      const svg = header?.format === 'svg' || isSvgItem(item);
      if (svg) {
        const intrinsic = svgIntrinsicSize(await item.file.text());
        if (signal.aborted) throw new DOMException('cancelled', 'AbortError');
        const plan = limitPlan(planResize(intrinsic, options, true), maxPixels);
        const runSvg = async (preferBitmap: boolean): Promise<ProcessResult> => {
          const canvas = await renderSvg(item.file, plan, intrinsic, signal);
          const source = await canvasToTransferSource(canvas, preferBitmap, signal);
          return processInWorker(
            {
              ...(source.bitmap !== undefined ? { bitmap: source.bitmap } : { file: source.file }),
              options,
              maxPixels,
              rasterized: { format: 'svg', sized: true },
              pixels: plan.width * plan.height,
            },
            signal,
          );
        };
        const preferBitmap = supportsBitmapTransfer();
        try {
          const result = await runSvg(preferBitmap);
          return { result, header };
        } catch (error) {
          if (preferBitmap && error instanceof BitmapTransferError) {
            const result = await runSvg(false);
            return { result, header };
          }
          throw error;
        }
      }
      // 文件头里读到了尺寸就按它给 Worker 池记账，让桌面端跑满 3 Worker 并发
      const shown = header !== null ? displaySize(header) : null;
      const width = item.width ?? shown?.width;
      const height = item.height ?? shown?.height;
      const pixels = width !== undefined && height !== undefined ? width * height : undefined;
      try {
        const result = await processInWorker(
          { file: item.file, options, maxPixels, pixels },
          signal,
        );
        return { result, header };
      } catch (error) {
        // Worker 解不了、但 <img> 也许能显示（Safari 的 HEIC、TIFF）：主线程解码后优先 ImageBitmap 零拷贝送进 Worker
        if (!(error instanceof ImageJobError && error.code === 'decode')) throw error;
        const runFallback = async (preferBitmap: boolean): Promise<ProcessResult> => {
          const source = await decodeWithImage(item.file, maxPixels, signal, preferBitmap).catch(
            (decodeError) => {
              if (signal.aborted) throw decodeError;
              throw error;
            },
          );
          return processInWorker(
            {
              ...(source.bitmap !== undefined ? { bitmap: source.bitmap } : { file: source.file }),
              options,
              maxPixels,
              rasterized: { format: header?.format ?? 'unknown', sized: false },
              pixels: source.width * source.height,
            },
            signal,
          );
        };
        const preferBitmap = supportsBitmapTransfer();
        try {
          const result = await runFallback(preferBitmap);
          return { result, header };
        } catch (fallbackError) {
          if (preferBitmap && fallbackError instanceof BitmapTransferError) {
            const result = await runFallback(false);
            return { result, header };
          }
          throw fallbackError;
        }
      }
    },
    [maxPixels, sniffItem],
  );

  /** 处理一张并把结果写回列表；出错也在这里落定，不往外抛 */
  const settleOne = useCallback(
    async (item: ImageItem, options: ImageJobOptions, signal: AbortSignal, gen: number) => {
      patch(item.id, (current) => ({ ...current, status: 'processing' }));
      try {
        const { result, header } = await processOne(item, options, signal);
        if (unmountedRef.current || gen !== generation.current) return;
        if (!itemsRef.current.some((each) => each.id === item.id)) return;
        // 在状态更新器外面创建对象 URL，避免 StrictMode 双调更新器导致 URL 泄漏
        const url = URL.createObjectURL(result.blob);
        patch(item.id, (current) => ({
          ...current,
          header: current.header ?? header,
          status: result.kept ? 'kept' : 'done',
          width: current.width ?? result.sourceWidth,
          height: current.height ?? result.sourceHeight,
          result: {
            blob: result.blob,
            url,
            name: outputName(item.file.name, result.format),
            format: result.format,
            width: result.width,
            height: result.height,
            kept: result.kept,
            notes: result.notes,
          },
        }));
      } catch (error) {
        if (unmountedRef.current) return;
        if (signal.aborted || gen !== generation.current) {
          // 用户点了停止：这张放回待处理；改设置引起的中断，invalidate 已经处理过
          if (gen === generation.current) {
            patch(item.id, (current) => ({ ...current, status: 'ready' }));
          }
          return;
        }
        const header = sniffCache.current.get(item.id) ?? null;
        const code: ImageFailure =
          error instanceof ImageJobError ? error.code : isSvgItem(item) ? 'decode' : 'unknown';
        patch(item.id, (current) => ({
          ...current,
          header: current.header ?? header,
          status: code === 'animated' ? 'skipped' : 'failed',
          error: code,
          detail: error instanceof Error ? error.message : String(error),
        }));
      }
    },
    [patch, processOne],
  );

  const run = useCallback(async (): Promise<void> => {
    if (controller.current !== null) return;
    const abort = new AbortController();
    controller.current = abort;
    const gen = generation.current;
    const options = jobRef.current;
    /** 列表快照要等下一次渲染才更新，处理过的记下来，免得同一张取两遍 */
    const seen = new Set<string>();
    const inflight = new Set<Promise<void>>();
    setRunning(true);
    try {
      for (;;) {
        if (abort.signal.aborted || gen !== generation.current) break;
        // 处理途中新拖进来的图也会在这一轮里接着处理
        const item = itemsRef.current.find((each) => each.status === 'ready' && !seen.has(each.id));
        // 没有可取的、或者同时处理的张数满了：等手上的某一张做完再看
        if (item === undefined || inflight.size >= lanes) {
          if (inflight.size === 0) break;
          await Promise.race(inflight);
          continue;
        }
        seen.add(item.id);
        const task = settleOne(item, options, abort.signal, gen).finally(() => {
          inflight.delete(task);
        });
        inflight.add(task);
      }
      await Promise.all(inflight);
    } finally {
      if (controller.current === abort) controller.current = null;
      if (!unmountedRef.current) setRunning(false);
    }
  }, [lanes, settleOne]);

  // 有待处理的图就自动开始：拖进来、改了设置、点了「继续」都走这里
  const pending = items.filter((item) => item.status === 'ready').length;
  useEffect(() => {
    if (paused || running || pending === 0) return;
    const timer = setTimeout(() => void run(), AUTO_START_MS);
    return () => clearTimeout(timer);
  }, [paused, pending, run, running]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      clearGen.current++;
      controller.current?.abort();
      if (flushTimer.current !== null) {
        clearTimeout(flushTimer.current);
        flushTimer.current = null;
      }
      for (const item of itemsRef.current) revoke(item);
    };
  }, []);

  return {
    items,
    patch,
    add,
    remove,
    clear,
    retry,
    stop,
    resume,
    pending,
    /** 正在处理，或者有图马上就要开始处理 */
    busy: running || (pending > 0 && !paused),
    /** 已经有了结局的张数：完成、保留原图、跳过、失败 */
    settled: items.filter((item) => item.status !== 'ready' && item.status !== 'processing').length,
    finished: items.filter((item) => item.result !== undefined),
  };
}
