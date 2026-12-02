import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImageJobOptions } from '../src/core/image/plan.ts';

/** 假 Worker：记下收到的任务与 transferList，测试里手动让它做完、崩掉或模拟 postMessage 报错 */
class FakeWorker {
  static all: FakeWorker[] = [];
  static onPost: ((message: { id: number }, transfer?: Transferable[]) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string; preventDefault: () => void }) => void) | null = null;
  readonly posted: { id: number; bitmap?: ImageBitmap; file?: Blob }[] = [];
  readonly transfers: (Transferable[] | undefined)[] = [];
  terminated = false;

  constructor() {
    FakeWorker.all.push(this);
  }

  postMessage(
    message: { id: number; bitmap?: ImageBitmap; file?: Blob },
    transfer?: Transferable[],
  ): void {
    FakeWorker.onPost?.(message, transfer);
    this.posted.push(message);
    this.transfers.push(transfer);
  }

  terminate(): void {
    this.terminated = true;
  }

  finish(): void {
    const id = this.posted.at(-1)?.id;
    this.onmessage?.({ data: { type: 'done', id, result: { id } } });
  }

  crash(): void {
    this.onerror?.({ message: 'out of memory', preventDefault: () => {} });
  }
}

const makeBitmap = (width = 200, height = 100): ImageBitmap & { close: ReturnType<typeof vi.fn> } =>
  ({ width, height, close: vi.fn() }) as unknown as ImageBitmap & {
    close: ReturnType<typeof vi.fn>;
  };

/** 已经交给某个 Worker 的任务 id，按开始的先后 */
const started = (): number[] =>
  FakeWorker.all.flatMap((w) => w.posted.map((m) => m.id)).sort((a, b) => a - b);
const job = (pixels: number) => ({
  file: new Blob(),
  options: {} as ImageJobOptions,
  maxPixels: 50,
  pixels,
});
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  FakeWorker.all = [];
  FakeWorker.onPost = null;
  vi.stubGlobal('Worker', FakeWorker);
  // Worker 池是模块级的，每个用例重新载入一份
  vi.resetModules();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('图片 Worker 池', () => {
  it('同时处理的像素不超过单张上限，排头放不下就等，后面的小图不插队', async () => {
    const { processInWorker } = await import('../src/ui/image-client.ts');
    const a = processInWorker(job(10));
    void processInWorker(job(45));
    void processInWorker(job(5));
    // 10 + 45 超过 50：第二张等着，第三张虽然放得下也排在它后面
    expect(started()).toEqual([1]);
    FakeWorker.all[0].finish();
    await expect(a).resolves.toEqual({ id: 1 });
    // 第一张做完：45 开始，45 + 5 正好放得下，一起开始
    expect(started()).toEqual([1, 2, 3]);
  });

  it('最多三个 Worker，做完的 Worker 接着处理排队的', async () => {
    const { processInWorker } = await import('../src/ui/image-client.ts');
    for (let i = 0; i < 4; i++) void processInWorker(job(1));
    expect(FakeWorker.all).toHaveLength(3);
    expect(started()).toEqual([1, 2, 3]);
    FakeWorker.all[1].finish();
    expect(started()).toEqual([1, 2, 3, 4]);
    expect(FakeWorker.all).toHaveLength(3);
    expect(FakeWorker.all[1].posted.map((m) => m.id)).toEqual([2, 4]);
  });

  it('取消正在处理的那张只关掉它的 Worker；取消排队的直接拿掉', async () => {
    const { processInWorker } = await import('../src/ui/image-client.ts');
    const first = new AbortController();
    const queued = new AbortController();
    const a = processInWorker(job(40), first.signal);
    const b = processInWorker(job(40), queued.signal);
    const c = processInWorker(job(40));
    queued.abort();
    await expect(b).rejects.toThrow('cancelled');
    expect(started()).toEqual([1]);
    first.abort();
    await expect(a).rejects.toThrow('cancelled');
    expect(FakeWorker.all[0].terminated).toBe(true);
    // 第三张换一个新 Worker 接着做
    expect(started()).toEqual([1, 3]);
    FakeWorker.all.at(-1)?.finish();
    await expect(c).resolves.toEqual({ id: 3 });
  });

  it('Worker 崩了只算手上这张失败，可以重试', async () => {
    const { ImageJobError, processInWorker } = await import('../src/ui/image-client.ts');
    const a = processInWorker(job(30));
    const b = processInWorker(job(30));
    FakeWorker.all[0].crash();
    const error = await a.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ImageJobError);
    expect((error as InstanceType<typeof ImageJobError>).code).toBe('crashed');
    await flush();
    expect(started()).toEqual([1, 2]);
    FakeWorker.all.at(-1)?.finish();
    await expect(b).resolves.toEqual({ id: 2 });
  });

  it('不知道像素数时用中等估算并发，不再独占整池退化成单线程', async () => {
    const { processInWorker } = await import('../src/ui/image-client.ts');
    // 桌面 50MP 上限：未知尺寸按 12MP 记账，3 张全部并行（36MP <= 50MP）
    for (let i = 0; i < 3; i++) {
      void processInWorker({
        file: new Blob(),
        options: {} as ImageJobOptions,
        maxPixels: 50_000_000,
        pixels: undefined,
      });
    }
    expect(started()).toEqual([1, 2, 3]);
    expect(FakeWorker.all).toHaveLength(3);
  });

  it('未知像素在小预算下仍按单张上限的一半约束并发', async () => {
    const { processInWorker } = await import('../src/ui/image-client.ts');
    // maxPixels=50：每张未知图估 25，前两张并行（50<=50），第三张等待
    void processInWorker({ ...job(0), pixels: undefined });
    void processInWorker({ ...job(0), pixels: undefined });
    void processInWorker({ ...job(0), pixels: undefined });
    expect(started()).toEqual([1, 2]);
    FakeWorker.all[0].finish();
    expect(started()).toEqual([1, 2, 3]);
  });

  it('全池空闲超时后自动回收 Worker，再来新任务会重建；超时前新任务取消回收并复用', async () => {
    vi.useFakeTimers();
    const { IDLE_TIMEOUT_MS, processInWorker } = await import('../src/ui/image-client.ts');
    const first = processInWorker(job(10));
    expect(FakeWorker.all).toHaveLength(1);
    FakeWorker.all[0].finish();
    await expect(first).resolves.toEqual({ id: 1 });

    // 未到空闲超时：新任务复用旧 Worker，且取消之前的回收计时
    vi.advanceTimersByTime(IDLE_TIMEOUT_MS / 2);
    expect(FakeWorker.all[0].terminated).toBe(false);
    const second = processInWorker(job(10));
    expect(FakeWorker.all).toHaveLength(1);
    FakeWorker.all[0].finish();
    await expect(second).resolves.toEqual({ id: 2 });

    // 再过半个超时仍未回收（计时已重置）
    vi.advanceTimersByTime(IDLE_TIMEOUT_MS - 1000);
    expect(FakeWorker.all[0].terminated).toBe(false);

    // 达到完整空闲超时后自动 terminate
    vi.advanceTimersByTime(1000);
    expect(FakeWorker.all[0].terminated).toBe(true);

    // 回收后再来任务能自动拉起新 Worker
    const third = processInWorker(job(10));
    expect(FakeWorker.all).toHaveLength(2);
    expect(FakeWorker.all[1].terminated).toBe(false);
    FakeWorker.all[1].finish();
    await expect(third).resolves.toEqual({ id: 3 });
  });

  it('ImageBitmap 通过 transferList 零拷贝移交，普通 Blob 任务不带 transferList', async () => {
    const { processInWorker } = await import('../src/ui/image-client.ts');
    const bitmap = makeBitmap(320, 180);
    const svgJob = processInWorker({
      bitmap,
      options: {} as ImageJobOptions,
      maxPixels: 50,
      pixels: 10,
      rasterized: { format: 'svg', sized: true },
    });
    const blobJob = processInWorker(job(10));

    expect(FakeWorker.all[0].posted[0]?.bitmap).toBe(bitmap);
    expect(FakeWorker.all[0].posted[0]?.file).toBeUndefined();
    expect(FakeWorker.all[0].transfers[0]).toEqual([bitmap]);
    expect(FakeWorker.all[1].transfers[0]).toBeUndefined();

    FakeWorker.all[0].finish();
    FakeWorker.all[1].finish();
    await expect(svgJob).resolves.toEqual({ id: 1 });
    await expect(blobJob).resolves.toEqual({ id: 2 });
    // 成功 transfer 后所有权归 Worker，主线程不重复 close
    expect(bitmap.close).not.toHaveBeenCalled();
  });

  it('已中止或排队中被取消时立即 close ImageBitmap；已发出取消则仅 terminate Worker', async () => {
    const { processInWorker } = await import('../src/ui/image-client.ts');

    const already = new AbortController();
    already.abort();
    const preAbortedBitmap = makeBitmap();
    await expect(
      processInWorker(
        { bitmap: preAbortedBitmap, options: {} as ImageJobOptions, maxPixels: 50, pixels: 10 },
        already.signal,
      ),
    ).rejects.toThrow('cancelled');
    expect(preAbortedBitmap.close).toHaveBeenCalledTimes(1);
    expect(FakeWorker.all).toHaveLength(0);

    const activeAbort = new AbortController();
    const queuedAbort = new AbortController();
    const activeBitmap = makeBitmap();
    const queuedBitmap = makeBitmap();
    const first = processInWorker(
      { bitmap: activeBitmap, options: {} as ImageJobOptions, maxPixels: 50, pixels: 40 },
      activeAbort.signal,
    );
    const second = processInWorker(
      { bitmap: queuedBitmap, options: {} as ImageJobOptions, maxPixels: 50, pixels: 40 },
      queuedAbort.signal,
    );

    queuedAbort.abort();
    await expect(second).rejects.toThrow('cancelled');
    expect(queuedBitmap.close).toHaveBeenCalledTimes(1);
    expect(FakeWorker.all).toHaveLength(1);

    activeAbort.abort();
    await expect(first).rejects.toThrow('cancelled');
    expect(FakeWorker.all[0].terminated).toBe(true);
    expect(activeBitmap.close).not.toHaveBeenCalled();
  });

  it('postMessage 不支持 ImageBitmap transfer（DataCloneError）时关闭位图、标记降级并继续调度后续任务', async () => {
    const { BitmapTransferError, processInWorker, supportsBitmapTransfer } =
      await import('../src/ui/image-client.ts');
    expect(supportsBitmapTransfer()).toBe(true);

    FakeWorker.onPost = (_message, transfer) => {
      if (transfer !== undefined && transfer.length > 0) {
        throw new DOMException('ImageBitmap cannot be transferred', 'DataCloneError');
      }
    };

    const bitmap = makeBitmap();
    const failed = processInWorker({
      bitmap,
      options: {} as ImageJobOptions,
      maxPixels: 50,
      pixels: 40,
      rasterized: { format: 'svg', sized: true },
    });
    const next = processInWorker(job(40));

    await expect(failed).rejects.toBeInstanceOf(BitmapTransferError);
    expect(bitmap.close).toHaveBeenCalledTimes(1);
    expect(supportsBitmapTransfer()).toBe(false);

    // 后续普通 Blob 任务正常派发，不卡死队列
    expect(started()).toEqual([2]);
    FakeWorker.all[0].finish();
    await expect(next).resolves.toEqual({ id: 2 });
  });

  it('postMessage 抛出其他异常时同样关闭位图并返回 ImageJobError(unknown)', async () => {
    const { ImageJobError, processInWorker, supportsBitmapTransfer } =
      await import('../src/ui/image-client.ts');
    let firstCall = true;
    FakeWorker.onPost = () => {
      if (firstCall) {
        firstCall = false;
        throw new Error('post failed');
      }
    };

    const bitmap = makeBitmap();
    const failed = processInWorker({
      bitmap,
      options: {} as ImageJobOptions,
      maxPixels: 50,
      pixels: 40,
    });
    const next = processInWorker(job(40));

    const err = await failed.catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ImageJobError);
    expect((err as InstanceType<typeof ImageJobError>).code).toBe('unknown');
    expect(bitmap.close).toHaveBeenCalledTimes(1);
    expect(supportsBitmapTransfer()).toBe(true);
    FakeWorker.all[0].finish();
    await expect(next).resolves.toEqual({ id: 2 });
  });
});
