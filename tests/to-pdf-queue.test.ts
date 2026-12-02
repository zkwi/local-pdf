import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HtmlToPdfResult, HtmlPdfStage, Producer } from '../src/core/pdfgen/html-to-pdf.ts';

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (reason?: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const hooks = vi.hoisted(() => {
  let states: unknown[] = [];
  let refs: { current: unknown }[] = [];
  let memos: { value: unknown; deps?: unknown[] }[] = [];
  let effects: { fn: () => void | (() => void); cleanup?: () => void }[] = [];
  let si = 0;
  let ri = 0;
  let mi = 0;
  let mounted = false;
  let renderFn: (() => unknown) | null = null;
  let latest: unknown;

  const rerender = (): void => {
    if (renderFn === null) return;
    si = 0;
    ri = 0;
    mi = 0;
    latest = renderFn();
  };

  return {
    mount<T>(fn: () => T): { current: () => T; unmount: () => void } {
      states = [];
      refs = [];
      memos = [];
      effects = [];
      mounted = false;
      renderFn = fn;
      rerender();
      mounted = true;
      for (const e of effects) {
        const cleanup = e.fn();
        if (typeof cleanup === 'function') e.cleanup = cleanup;
      }
      return {
        current: () => latest as T,
        unmount: () => {
          for (const e of effects) e.cleanup?.();
          renderFn = null;
        },
      };
    },
    useState<T>(init: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
      const idx = si++;
      if (!(idx in states)) {
        states[idx] = typeof init === 'function' ? (init as () => T)() : init;
      }
      const setState = (next: T | ((prev: T) => T)): void => {
        states[idx] =
          typeof next === 'function' ? (next as (prev: T) => T)(states[idx] as T) : next;
        rerender();
      };
      return [states[idx] as T, setState];
    },
    useRef<T>(init: T): { current: T } {
      const idx = ri++;
      if (!(idx in refs)) refs[idx] = { current: init };
      return refs[idx] as { current: T };
    },
    useCallback<T extends (...args: never[]) => unknown>(fn: T): T {
      return fn;
    },
    useMemo<T>(fn: () => T, deps?: unknown[]): T {
      const idx = mi++;
      const prev = memos[idx];
      if (
        prev === undefined ||
        deps === undefined ||
        prev.deps === undefined ||
        deps.length !== prev.deps.length ||
        deps.some((d, i) => !Object.is(d, prev.deps![i]))
      ) {
        memos[idx] = { value: fn(), deps };
      }
      return memos[idx].value as T;
    },
    useEffect(fn: () => void | (() => void)): void {
      if (!mounted) effects.push({ fn });
    },
  };
});

interface RunCall {
  readonly title: string;
  readonly signal?: AbortSignal;
  readonly deferred: Deferred<HtmlToPdfResult>;
}

const pdfCalls = vi.hoisted(() => ({
  list: [] as RunCall[],
}));

vi.mock('react', () => ({
  useCallback: hooks.useCallback,
  useEffect: hooks.useEffect,
  useMemo: hooks.useMemo,
  useRef: hooks.useRef,
  useState: hooks.useState,
}));

vi.mock('../src/core/pdfgen/word.ts', () => ({
  prepareDocx: vi.fn(async () => []),
}));

vi.mock('../src/core/pdfgen/html-to-pdf.ts', () => ({
  htmlToPdf: vi.fn(
    (
      _producer: Producer,
      options: { title?: string },
      hooksOpt?: {
        signal?: AbortSignal;
        onProgress?: (s: HtmlPdfStage, d: number, t: number) => void;
      },
    ) => {
      const d = deferred<HtmlToPdfResult>();
      pdfCalls.list.push({
        title: options.title ?? '',
        signal: hooksOpt?.signal,
        deferred: d,
      });
      return d.promise;
    },
  ),
}));

import { DEFAULT_DOC_OPTIONS, useToPdfQueue } from '../src/hooks/useToPdfQueue.ts';

const fakeResult = (): HtmlToPdfResult => {
  const blob = new Blob([new Uint8Array([37, 80, 68, 70])], { type: 'application/pdf' });
  return {
    blob,
    get bytes() {
      return new Uint8Array([37, 80, 68, 70]);
    },
    pages: 1,
    imagesSkipped: 0,
    unsupportedImageFormats: [],
    charactersReplaced: 0,
    blockedContent: 0,
  };
};

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 15));

describe('useToPdfQueue 队列取消、立即重试与临界取消', () => {
  beforeEach(() => {
    pdfCalls.list = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:pdf-test');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('排队中取消后立即重试时，旧回调不覆盖新状态也不删除新 AbortController', async () => {
    const { current, unmount } = hooks.mount(() => useToPdfQueue());
    try {
      const fileA = new File(['a'], 'alpha.docx');
      const fileB = new File(['b'], 'beta.docx');
      current().enqueue('word', [fileA, fileB], new Map(), DEFAULT_DOC_OPTIONS);
      await flush();

      const jobA = current().jobs.find((j) => j.file === fileA)!;
      const jobB = current().jobs.find((j) => j.file === fileB)!;
      expect(jobA.status).toBe('running');
      expect(jobB.status).toBe('queued');
      expect(pdfCalls.list.map((c) => c.title)).toEqual(['alpha']);

      // 1) 取消仍在排队的 B → 立即反馈 cancelled
      current().cancel(jobB.id);
      expect(current().jobs.find((j) => j.id === jobB.id)?.status).toBe('cancelled');

      // 2) 趁 A 仍在运行立刻重试 B → 分配 ctrl2 并重新排到队尾
      current().retry(jobB.id);
      expect(current().jobs.find((j) => j.id === jobB.id)?.status).toBe('queued');

      // 3) A 完成后，旧 ctrl1 回调先跑过，不得覆盖 B 状态，也不得删掉 ctrl2
      pdfCalls.list[0].deferred.resolve(fakeResult());
      await flush();

      expect(current().jobs.find((j) => j.id === jobA.id)?.status).toBe('done');
      expect(current().jobs.find((j) => j.id === jobB.id)?.status).toBe('running');
      expect(pdfCalls.list.map((c) => c.title)).toEqual(['alpha', 'beta']);

      // 4) B 正在运行时点取消：ctrl2 必须仍在 controllers Map 中并被真正 abort
      const betaCall = pdfCalls.list[1];
      expect(betaCall.signal?.aborted).toBe(false);
      current().cancel(jobB.id);
      expect(betaCall.signal?.aborted).toBe(true);
      expect(current().jobs.find((j) => j.id === jobB.id)?.cancelling).toBe(true);

      betaCall.deferred.reject(new DOMException('Aborted', 'AbortError'));
      await flush();
      expect(current().jobs.find((j) => j.id === jobB.id)?.status).toBe('cancelled');
      expect(current().jobs.find((j) => j.id === jobB.id)?.cancelling).toBe(false);
    } finally {
      unmount();
    }
  });

  it('htmlToPdf 刚 resolve 的临界窗口内取消时正确落定 cancelled，不永久卡死 running', async () => {
    const { current, unmount } = hooks.mount(() => useToPdfQueue());
    try {
      const file = new File(['a'], 'edge.docx');
      current().enqueue('word', [file], new Map(), DEFAULT_DOC_OPTIONS);
      await flush();

      const job = current().jobs[0];
      expect(job.status).toBe('running');
      expect(pdfCalls.list).toHaveLength(1);

      // 模拟 htmlToPdf 在被取消的同一微任务窗口内正常 resolve（未抛 AbortError）
      current().cancel(job.id);
      expect(pdfCalls.list[0].signal?.aborted).toBe(true);
      expect(current().jobs[0].cancelling).toBe(true);

      pdfCalls.list[0].deferred.resolve(fakeResult());
      await flush();

      const settled = current().jobs[0];
      expect(settled.status).toBe('cancelled');
      expect(settled.cancelling).toBe(false);
      expect(settled.finishedAt).toBeTypeOf('number');
      expect(settled.result).toBeUndefined();
      expect(URL.createObjectURL).not.toHaveBeenCalled();
    } finally {
      unmount();
    }
  });
});
