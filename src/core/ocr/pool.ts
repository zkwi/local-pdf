import type { ConvertOptions } from '../contracts/options.ts';
import type { CreatedOcrEngine } from './create.ts';
import { createOcrEngine } from './create.ts';
import type { OcrEngine, OcrEngineContext } from './engine.ts';
import { resolveOcrLanguage } from './languages.ts';

/** 转换 Worker 空闲这么久后自动销毁 OCR 引擎，回收 WASM 与嵌套 Worker 内存 */
export const DEFAULT_OCR_IDLE_MS = 60_000;

export type OcrEngineFactory = (
  options: ConvertOptions,
  context: OcrEngineContext,
) => Promise<CreatedOcrEngine>;

interface CachedEntry {
  readonly key: string;
  readonly created: CreatedOcrEngine;
}

/**
 * 按 (ocrQuality, language) 短时复用 OCR 引擎：
 * - 多份扫描 PDF 连续转换时跳过重复的模型加载与 ORT 初始化；
 * - 切换质量或语言、发生识别/转换异常、或空闲超时后立即 terminate()。
 */
export class OcrEnginePool {
  #factory: OcrEngineFactory;
  #idleMs: number;
  #current: CachedEntry | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(factory: OcrEngineFactory = createOcrEngine, idleMs = DEFAULT_OCR_IDLE_MS) {
    this.#factory = factory;
    this.#idleMs = idleMs;
  }

  async acquire(options: ConvertOptions, context: OcrEngineContext): Promise<CreatedOcrEngine> {
    this.#clearTimer();
    const key = `${options.ocrQuality}:${resolveOcrLanguage(options)}`;
    if (this.#current !== null && this.#current.key === key) {
      return this.#borrow(this.#current);
    }
    if (this.#current !== null) {
      await this.dispose();
    }
    const created = await this.#factory(options, context);
    const entry: CachedEntry = { key, created };
    this.#current = entry;
    return this.#borrow(entry);
  }

  /** 单份文档正常结束后调用：若持有引擎则开始空闲倒计时 */
  scheduleIdle(): void {
    this.#clearTimer();
    if (this.#current === null) return;
    const handle = setTimeout(() => {
      this.#timer = null;
      void this.dispose();
    }, this.#idleMs);
    if (typeof handle === 'object' && handle !== null && 'unref' in handle) {
      (handle as { unref?: () => void }).unref?.();
    }
    this.#timer = handle;
  }

  async dispose(): Promise<void> {
    this.#clearTimer();
    const entry = this.#current;
    this.#current = null;
    if (entry !== null) {
      await entry.created.engine.terminate().catch(() => undefined);
    }
  }

  #clearTimer(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
  }

  #borrow(entry: CachedEntry): CreatedOcrEngine {
    const raw = entry.created.engine;
    const pool = this;
    const borrowed: OcrEngine = {
      name: raw.name,
      async recognize(canvas, scale, pageIndex) {
        pool.#clearTimer();
        try {
          return await raw.recognize(canvas, scale, pageIndex);
        } catch (error) {
          if (pool.#current === entry) {
            await pool.dispose();
          }
          throw error;
        }
      },
      async terminate() {
        // 生命周期由池管理；外层 convert 不直接销毁共享引擎
      },
    };
    return { engine: borrowed, warnings: entry.created.warnings };
  }
}
