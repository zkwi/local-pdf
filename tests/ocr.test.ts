import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OcrResultItem } from '@paddleocr/paddleocr-js';
import { DEFAULT_OPTIONS } from '../src/core/contracts/options.ts';
import type { PrimitivePage, PrimitiveTextSpan } from '../src/core/contracts/primitives.ts';
import { CancelledError, convert } from '../src/core/converter/convert.ts';
import { languageSpec, OCR_LANGUAGES } from '../src/core/ocr/languages.ts';
import { fetchWithProgress } from '../src/core/ocr/model-cache.ts';
import { createPaddleEngine, paddleItemsToSpans } from '../src/core/ocr/paddle.ts';
import { localModelUrl, selectPaddleModels } from '../src/core/ocr/paddle-models.ts';
import { OcrEnginePool } from '../src/core/ocr/pool.ts';
import {
  estimateOcrFontSize,
  isScanWithTextLayer,
  mergeOcrSpans,
  normalizeOcrBullets,
  shouldRunOcr,
  snapFontSizes,
  unifyOcrFontSizes,
} from '../src/core/ocr/engine.ts';
import { computeTextHealth, PdfSession } from '../src/core/pdf/extractor.ts';
import { span } from './helpers.ts';

const item = (poly: [number, number][], text: string, score = 0.95): OcrResultItem => ({
  poly,
  text,
  score,
});

describe('paddleItemsToSpans', () => {
  it('四边形框按渲染倍率换算回页面坐标', () => {
    // 六个汉字、20pt 高、120pt 宽：中文行的字号按框宽 / 字数估（20），不按框高（18）
    const spans = paddleItemsToSpans(
      [
        item(
          [
            [300, 600],
            [660, 600],
            [660, 660],
            [300, 660],
          ],
          '这是一行中文',
        ),
      ],
      3,
      4,
    );
    expect(spans).toHaveLength(1);
    const s = spans[0];
    expect(s.bbox.x).toBeCloseTo(100);
    expect(s.bbox.y).toBeCloseTo(200);
    expect(s.bbox.width).toBeCloseTo(120);
    expect(s.bbox.height).toBeCloseTo(20);
    expect(s.baseline).toBeGreaterThan(s.bbox.y + s.bbox.height * 0.7);
    expect(s.baseline).toBeLessThan(s.bbox.y + s.bbox.height);
    expect(s.fontSize).toBeCloseTo(20);
    expect(s.pageIndex).toBe(4);
    expect(s.source).toBe('ocr');
    expect(s.confidence).toBeCloseTo(0.95);
    expect(s.vertical).toBe(false);
  });

  it('空文本丢弃，置信度截到 0~1', () => {
    const spans = paddleItemsToSpans(
      [
        item(
          [
            [0, 0],
            [10, 0],
            [10, 10],
            [0, 10],
          ],
          '   ',
        ),
        item(
          [
            [0, 0],
            [10, 0],
            [10, 10],
            [0, 10],
          ],
          'ok',
          1.7,
        ),
      ],
      1,
      0,
    );
    expect(spans).toHaveLength(1);
    expect(spans[0].confidence).toBe(1);
  });

  it('输出按基线再按 x 排序，方便后续行聚类', () => {
    const box = (x: number, y: number): [number, number][] => [
      [x, y],
      [x + 50, y],
      [x + 50, y + 10],
      [x, y + 10],
    ];
    const spans = paddleItemsToSpans(
      [item(box(200, 100), 'c'), item(box(0, 100), 'a'), item(box(0, 20), 'top')],
      1,
      0,
    );
    expect(spans.map((s) => s.text)).toEqual(['top', 'a', 'c']);
  });

  it('接近竖直的框标记为竖排', () => {
    const spans = paddleItemsToSpans(
      [
        item(
          [
            [100, 0],
            [100, 300],
            [80, 300],
            [80, 0],
          ],
          '竖排',
        ),
      ],
      1,
      0,
    );
    expect(spans[0].vertical).toBe(true);
    expect(spans[0].rotation).toBe(90);
  });
});

describe('selectPaddleModels', () => {
  it('极速档用 tiny，高精度档用 small', () => {
    expect(selectPaddleModels('fast', 'zh').det.name).toBe('PP-OCRv6_tiny_det');
    expect(selectPaddleModels('balanced', 'zh').rec.name).toBe('PP-OCRv6_small_rec');
  });

  it('tiny 不支持日文，自动升到 small', () => {
    const s = selectPaddleModels('fast', 'ja');
    expect(s.quality).toBe('balanced');
    expect(s.lang).toBe('japan');
    expect(s.det.name).toBe('PP-OCRv6_small_det');
  });

  it('总字节数等于两份模型之和', () => {
    const s = selectPaddleModels('fast', 'en');
    expect(s.totalBytes).toBe(s.det.bytes + s.rec.bytes);
  });

  it('本地模型 URL 落在 ocr-models/ 下', () => {
    const s = selectPaddleModels('fast', 'zh');
    expect(localModelUrl('https://x/app/', s.det)).toBe(
      'https://x/app/ocr-models/PP-OCRv6_tiny_det_onnx_infer.tar',
    );
  });
});

describe('languageSpec', () => {
  it('每种语言都有 PaddleOCR 的 lang 映射', () => {
    for (const lang of OCR_LANGUAGES) expect(lang.paddle).toBeTruthy();
    expect(languageSpec('zh-Hant').paddle).toBe('chinese_cht');
  });
});

const fakeSpan = (text: string, y: number, rotation = 0): PrimitiveTextSpan => ({
  id: `s${y}-${text.length}`,
  pageIndex: 0,
  text,
  bbox: { x: 50, y, width: 80, height: 9 },
  baseline: y + 8,
  fontSize: 9,
  fontKey: 'f',
  fontName: 'f',
  fontFamily: 'sans-serif',
  bold: false,
  italic: false,
  rotation,
  vertical: false,
  source: 'native-pdf',
  confidence: 1,
  hasEOL: false,
});

const fakePage = (
  spans: PrimitiveTextSpan[],
  imageCoverage: number,
  hiddenText = false,
): PrimitivePage => ({
  index: 0,
  width: 595,
  height: 842,
  rotation: 0,
  spans,
  images: [],
  segments: [],
  links: [],
  textHealth: {
    charCount: spans.reduce((n, s) => n + s.text.trim().length, 0),
    printableRatio: 1,
    replacementRatio: 0,
    imageCoverage,
    textCoverage: 0.05,
    suspicious: false,
    hiddenText,
  },
  ocrApplied: false,
});

// 页眉一行 + 斜着的水印 + 右下角页码，一共三十多个字
const decorative = [
  fakeSpan('淘宝：考试大神店 更新：2022.08.28 已备案知识产权，侵权必究', 26),
  fakeSpan('考试大神店', 321, 315),
  fakeSpan('99', 822),
];

describe('shouldRunOcr', () => {
  it('整页是图、文字层只有页眉、页码和水印：要 OCR', () => {
    expect(shouldRunOcr(fakePage(decorative, 0.86), 'auto')).toBe(true);
  });

  it('正文区有真实文字（图注）：不 OCR', () => {
    const withCaption = [...decorative, fakeSpan('图 3-1 系统架构示意', 700)];
    expect(shouldRunOcr(fakePage(withCaption, 0.86), 'auto')).toBe(false);
  });

  it('图不够大时不 OCR；策略 off / force 直接决定', () => {
    expect(shouldRunOcr(fakePage(decorative, 0.4), 'auto')).toBe(false);
    expect(shouldRunOcr(fakePage(decorative, 0.86), 'off')).toBe(false);
    expect(shouldRunOcr(fakePage([], 0), 'force')).toBe(true);
  });
});

describe('isScanWithTextLayer', () => {
  const body = Array.from({ length: 14 }, (_, i) =>
    fakeSpan('这是一行有二十多个字的正文文字内容，用来凑够字数。', 100 + i * 14),
  );

  it('全是不可见文字且不稀疏：是带文字层的扫描页', () => {
    expect(isScanWithTextLayer(fakePage(body, 1, true))).toBe(true);
  });

  it('文字可见、或只有零星标签：不是', () => {
    expect(isScanWithTextLayer(fakePage(body, 1, false))).toBe(false);
    expect(
      isScanWithTextLayer(fakePage([fakeSpan('图 1', 300), fakeSpan('表 2', 400)], 1, true)),
    ).toBe(false);
  });
});

describe('snapFontSizes', () => {
  const at = (text: string, size: number): PrimitiveTextSpan => ({
    ...fakeSpan(text, 100),
    fontSize: size,
  });

  it('主流字号附近的都吸附过去，明显大的保留，离谱的压到上限', () => {
    const spans = [
      at('这是正文第一行的文字内容', 9.5),
      at('这是正文第二行的文字内容', 11.2),
      at('这是正文第三行的文字内容', 10.1),
      at('章节标题', 15),
      at('。', 143),
    ];
    const sizes = snapFontSizes(spans).map((s) => s.fontSize);
    expect(sizes.slice(0, 3)).toEqual([10.1, 10.1, 10.1]);
    expect(sizes[3]).toBe(15);
    expect(sizes[4]).toBeCloseTo(30.3, 1);
  });

  it('没有文字时原样返回', () => {
    expect(snapFontSizes([])).toEqual([]);
  });
});

describe('estimateOcrFontSize', () => {
  it('中文为主的行按框宽 / 字数估，不受勾选框把框撑高的影响', () => {
    // 14 个全角字 140pt 宽 → 10pt；按框高会估成 17
    expect(estimateOcrFontSize('功能模块：文本生成、图片合成', 140, 19, false)).toBeCloseTo(10);
  });

  it('西文行和字太少的短行仍按框高估', () => {
    expect(estimateOcrFontSize('XMP-tc260', 51, 11, false)).toBeCloseTo(9.9);
    expect(estimateOcrFontSize('图片', 24, 14, false)).toBeCloseTo(12.6);
  });

  it('竖排按框宽估', () => {
    expect(estimateOcrFontSize('竖排的一行文字', 20, 140, true)).toBeCloseTo(18);
  });
});

describe('normalizeOcrBullets', () => {
  const ocr = (init: Parameters<typeof span>[0], confidence = 1): PrimitiveTextSpan => ({
    ...span(init),
    source: 'ocr',
    confidence,
  });

  it('行首很小的 "O" 改成实心圆点，字号和置信度跟着它那一行', () => {
    const spans = [
      ocr({
        text: '使用“AI生成”提示文字，位于图片、视频下方。',
        x: 79,
        baseline: 645,
        fontSize: 12.3,
      }),
      ocr({ text: 'O', x: 101, baseline: 667, fontSize: 4.5, width: 4.7 }, 0.44),
      ocr({ text: '显式标识位置示例图', x: 128.3, baseline: 670.3, fontSize: 12.3 }, 0.99),
    ];
    const out = normalizeOcrBullets(spans);
    expect(out[1].text).toBe('• ');
    expect(out[1].fontSize).toBe(12.3);
    expect(out[1].confidence).toBe(0.99);
    expect(out[0]).toBe(spans[0]);
  });

  it('正常大小的 "o"、不在行首的、右边没有文字的都不动', () => {
    const spans = [
      ocr({ text: '这是一行正文的内容', x: 79, baseline: 100, fontSize: 12 }),
      ocr({ text: 'o', x: 79, baseline: 122, fontSize: 12 }),
      ocr({ text: '接口', x: 79, baseline: 144, fontSize: 12 }),
      ocr({ text: 'o', x: 110, baseline: 144, fontSize: 4 }),
      ocr({ text: 'o', x: 79, baseline: 166, fontSize: 4 }),
    ];
    const out = normalizeOcrBullets(spans);
    expect(out.map((s) => s.text)).toEqual(spans.map((s) => s.text));
  });
});

describe('unifyOcrFontSizes', () => {
  const page = (index: number, size: number, chars: number, ocrApplied: boolean): PrimitivePage => {
    const s: PrimitiveTextSpan = {
      ...span({ text: '字'.repeat(chars), x: 72, baseline: 100, fontSize: size }),
      source: ocrApplied ? 'ocr' : 'native-pdf',
    };
    return {
      index,
      width: 595,
      height: 842,
      rotation: 0,
      spans: [s, { ...s, id: `${index}-title`, text: '标题', fontSize: size * 1.6 }],
      images: [],
      segments: [],
      links: [],
      textHealth: {
        charCount: chars,
        printableRatio: 1,
        replacementRatio: 0,
        imageCoverage: 1,
        textCoverage: 0.3,
        suspicious: false,
        hiddenText: false,
      },
      ocrApplied,
    };
  };

  it('相近的页正文字号统一成文档主流字号，差得远的页和原生页不动', () => {
    const pages = unifyOcrFontSizes([
      page(0, 14.4, 100, true),
      page(1, 12.3, 300, true),
      page(2, 9, 50, true),
      page(3, 14.4, 200, false),
    ]);
    expect(pages[0].spans[0].fontSize).toBe(12.3);
    // 标题不是主流字号，保持原值
    expect(pages[0].spans[1].fontSize).toBeCloseTo(14.4 * 1.6);
    expect(pages[1].spans[0].fontSize).toBe(12.3);
    expect(pages[2].spans[0].fontSize).toBe(9);
    expect(pages[3].spans[0].fontSize).toBe(14.4);
  });

  it('没有 OCR 页时原样返回', () => {
    const input = [page(0, 12, 100, false)];
    expect(unifyOcrFontSizes(input)[0]).toBe(input[0]);
  });
});

describe('mergeOcrSpans：旋转水印不遮挡正文', () => {
  it('45° 大外接框水印不会丢弃页面中部的 OCR 正文', () => {
    const watermark: PrimitiveTextSpan = {
      ...fakeSpan('机密水印仅供内部参考', 200, 45),
      bbox: { x: 80, y: 150, width: 420, height: 420 },
    };
    const header = fakeSpan('页眉文字', 24, 0);
    const ocrSpans: PrimitiveTextSpan[] = [
      { ...fakeSpan('页眉文字', 24, 0), id: 'o0', source: 'ocr' },
      { ...fakeSpan('位于水印外接框内部的真实正文内容', 300, 0), id: 'o1', source: 'ocr' },
    ];
    const merged = mergeOcrSpans([watermark, header], ocrSpans);
    expect(merged.some((s) => s.text === '位于水印外接框内部的真实正文内容')).toBe(true);
    // 水平页眉仍优先保留原生版本，不重复
    expect(merged.filter((s) => s.text === '页眉文字')).toHaveLength(1);
  });
});

describe('computeTextHealth：非符号字体 PUA 乱码检测', () => {
  it('非符号字体出现大量 U+E000..U+F8FF 私用区字符触发 suspicious: true', () => {
    const garbled = span({
      text: '\uE001\uE002\uE003\uE004\uE005\uE006\uE007\uE008正常字',
      x: 72,
      baseline: 100,
      fontName: 'FZSSJW',
    });
    const health = computeTextHealth([garbled], [], 595, 842);
    expect(health.suspicious).toBe(true);
    expect(health.replacementRatio).toBeGreaterThan(0.5);
  });

  it('Wingdings / Symbol 符号字体的私用区符号不误判为乱码', () => {
    const bullets = span({
      text: '\uF0B7\uF0B7\uF0B7',
      x: 72,
      baseline: 100,
      fontName: 'ABCDE+Wingdings',
    });
    const health = computeTextHealth([bullets], [], 595, 842);
    expect(health.suspicious).toBe(false);
  });
});

describe('OcrEnginePool', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('同 (quality, language) 复用引擎；换参、识别报错或空闲超时自动销毁', async () => {
    vi.useFakeTimers();
    let createdCount = 0;
    let terminatedCount = 0;
    let shouldFail = false;

    const pool = new OcrEnginePool(async (options) => {
      createdCount++;
      return {
        warnings: [],
        engine: {
          name: `mock-${options.ocrQuality}-${options.ocrLanguage}-${createdCount}`,
          async recognize() {
            if (shouldFail) throw new Error('wasm oom');
            return [];
          },
          async terminate() {
            terminatedCount++;
          },
        },
      };
    }, 60_000);

    const ctx = { assetBase: 'http://localhost/' };
    const e1 = await pool.acquire({ ...DEFAULT_OPTIONS, ocrQuality: 'fast', locale: 'zh-CN' }, ctx);
    const e2 = await pool.acquire({ ...DEFAULT_OPTIONS, ocrQuality: 'fast', locale: 'zh-CN' }, ctx);
    expect(createdCount).toBe(1);
    expect(e1.engine.name).toBe(e2.engine.name);

    // 切换清晰度 → 销毁旧引擎并新建
    const e3 = await pool.acquire(
      { ...DEFAULT_OPTIONS, ocrQuality: 'balanced', locale: 'zh-CN' },
      ctx,
    );
    expect(createdCount).toBe(2);
    expect(terminatedCount).toBe(1);

    // 识别报错 → 立即销毁
    shouldFail = true;
    await expect(e3.engine.recognize({} as OffscreenCanvas, 1, 0)).rejects.toThrow('wasm oom');
    expect(terminatedCount).toBe(2);

    // 重建后空闲 60s → 自动 terminate
    shouldFail = false;
    await pool.acquire({ ...DEFAULT_OPTIONS, ocrQuality: 'balanced', locale: 'zh-CN' }, ctx);
    expect(createdCount).toBe(3);
    pool.scheduleIdle();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(terminatedCount).toBe(3);
  });
});

describe('fetchWithProgress 节流', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('高频流式分块时按 ~100ms 节流回调，并始终上报最终字节数', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < 20; i++) {
          controller.enqueue(new Uint8Array(100));
        }
        controller.close();
      },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(stream, { headers: { 'content-length': '2000' } }),
    );
    let clock = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => {
      clock += 10; // 20 个分块共经过 200ms
      return clock;
    });

    const events: number[] = [];
    const blob = await fetchWithProgress('https://example.test/m.tar', 2000, (p) => {
      events.push(p.loaded);
    });
    expect(blob.size).toBe(2000);
    // 20 个分块被节流到远少于 20 次，且末次精确等于 2000
    expect(events.length).toBeLessThanOrEqual(4);
    expect(events[events.length - 1]).toBe(2000);
  });
});

describe('convert OCR 流程：替换乱码、跳过已识别整页图裁剪、分条取消与画布释放', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockCanvas(w = 600, h = 800): OffscreenCanvas {
    return { width: w, height: h } as unknown as OffscreenCanvas;
  }

  function makeStubSession(page: PrimitivePage, canvases: OffscreenCanvas[]) {
    let stripCalls = 0;
    const session = {
      pageCount: 1,
      metadata: { pageCount: 1, sourceFileName: 'stub.pdf' },
      warnings: [],
      async extractPage() {
        return page;
      },
      async renderPage() {
        const c = mockCanvas();
        canvases.push(c);
        return { canvas: c, scale: 2 };
      },
      async renderStrip() {
        stripCalls++;
        const c = mockCanvas(600, 400);
        canvases.push(c);
        return { canvas: c, scale: 2 };
      },
      releasePage() {},
      async destroy() {},
      get stripCalls() {
        return stripCalls;
      },
    };
    return session;
  }

  it('suspicious 乱码页用 OCR 结果替换坏原生 span，且成功后不再裁剪整页扫描图', async () => {
    const canvases: OffscreenCanvas[] = [];
    const badNative = span({
      text: '\uFFFD\uFFFD\uFFFD\uFFFD\uFFFD\uFFFD',
      x: 72,
      baseline: 120,
      width: 200,
    });
    const page: PrimitivePage = {
      index: 0,
      width: 595,
      height: 842,
      rotation: 0,
      ocrApplied: false,
      spans: [badNative],
      images: [
        {
          id: 'full-img',
          pageIndex: 0,
          isMask: false,
          bbox: { x: 0, y: 0, width: 595, height: 842 },
        },
      ],
      segments: [],
      links: [],
      textHealth: {
        charCount: 6,
        printableRatio: 0,
        replacementRatio: 1,
        imageCoverage: 1,
        textCoverage: 0.05,
        suspicious: true,
        hiddenText: false,
      },
    };
    const stub = makeStubSession(page, canvases);
    vi.spyOn(PdfSession, 'open').mockResolvedValue(stub as unknown as PdfSession);

    const ocrBody = Array.from({ length: 4 }, (_, i) => ({
      ...span({
        text: `这是第${i + 1}行通过光学字符识别还原出来的清晰中文正文内容`,
        x: 72,
        baseline: 120 + i * 20,
        width: 300,
      }),
      id: `ocr-${i}`,
      source: 'ocr' as const,
    }));

    const result = await convert(
      {
        data: new ArrayBuffer(8),
        fileName: 'garbled.pdf',
        options: { ...DEFAULT_OPTIONS, output: 'markdown', ocr: 'auto', detectTables: false },
        assetBase: 'http://localhost/',
      },
      {
        acquireOcrEngine: async () => ({
          warnings: [],
          engine: {
            name: 'mock-ocr',
            async recognize() {
              return ocrBody;
            },
            async terminate() {},
          },
        }),
      },
    );

    const mdText = await result.outputs[0].blob.text();
    expect(mdText).toContain('通过光学字符识别还原出来的清晰中文正文内容');
    expect(mdText).not.toContain('\uFFFD');
    // OCR 成功后未触发整页图裁剪（若是真调用 cropToPng 在 Node 下无真实 OffscreenCanvas 也会抛 image-extract-failed）
    expect(result.report.pages[0].images).toBe(0);
    expect(result.report.warnings.some((w) => w.code === 'image-extract-failed')).toBe(false);
    // 渲染画布已在 finally 清零释放
    expect(canvases.every((c) => c.width === 0 && c.height === 0)).toBe(true);
  });

  it('ocr: force 用 OCR 结果替换原生文字；ocr 稀疏回退或失败时保留整页图裁剪路径', async () => {
    const canvases: OffscreenCanvas[] = [];
    const oldNative = span({
      text: '被强制重认的旧原生文字',
      x: 72,
      baseline: 120,
      width: 200,
    });
    const makeScanPage = (spans: PrimitiveTextSpan[]): PrimitivePage => ({
      index: 0,
      width: 595,
      height: 842,
      rotation: 0,
      ocrApplied: false,
      spans,
      images: [
        {
          id: 'full-img',
          pageIndex: 0,
          isMask: false,
          bbox: { x: 0, y: 0, width: 595, height: 842 },
        },
      ],
      segments: [],
      links: [],
      textHealth: {
        charCount: spans.reduce((n, s) => n + s.text.length, 0),
        printableRatio: 1,
        replacementRatio: 0,
        imageCoverage: 1,
        textCoverage: 0.05,
        suspicious: false,
        hiddenText: false,
      },
    });

    // 1) force 模式：即使原页非 suspicious，也用 OCR 替换原生 span
    vi.spyOn(PdfSession, 'open').mockResolvedValueOnce(
      makeStubSession(makeScanPage([oldNative]), canvases) as unknown as PdfSession,
    );
    const forced = await convert(
      {
        data: new ArrayBuffer(8),
        fileName: 'force.pdf',
        options: { ...DEFAULT_OPTIONS, output: 'markdown', ocr: 'force', detectTables: false },
        assetBase: 'http://localhost/',
      },
      {
        acquireOcrEngine: async () => ({
          warnings: [],
          engine: {
            name: 'mock-ocr',
            async recognize() {
              return [
                {
                  ...span({ text: '强制重认后的新文字', x: 72, baseline: 120, width: 200 }),
                  id: 'ocr-force',
                  source: 'ocr' as const,
                },
              ];
            },
            async terminate() {},
          },
        }),
      },
    );
    const forcedMd = await forced.outputs[0].blob.text();
    expect(forcedMd).toContain('强制重认后的新文字');
    expect(forcedMd).not.toContain('被强制重认的旧原生文字');

    // 2) auto 稀疏回退：page.ocrApplied=false，仍会进入整页图裁剪（Node 无真实 OffscreenCanvas 会产生 image-extract-failed 证明确实尝试了裁剪）
    vi.spyOn(PdfSession, 'open').mockResolvedValueOnce(
      makeStubSession(makeScanPage([]), canvases) as unknown as PdfSession,
    );
    const sparse = await convert(
      {
        data: new ArrayBuffer(8),
        fileName: 'sparse.pdf',
        options: { ...DEFAULT_OPTIONS, output: 'markdown', ocr: 'auto', detectTables: false },
        assetBase: 'http://localhost/',
      },
      {
        acquireOcrEngine: async () => ({
          warnings: [],
          engine: {
            name: 'mock-ocr',
            async recognize() {
              return [
                {
                  ...span({ text: '封面', x: 72, baseline: 120, width: 40 }),
                  id: 'ocr-sparse',
                  source: 'ocr' as const,
                },
              ];
            },
            async terminate() {},
          },
        }),
      },
    );
    const sparseCodes = sparse.report.pages[0].warnings.map((w) => w.code);
    expect(sparseCodes).toContain('ocr-sparse-kept-image');
    expect(sparseCodes).toContain('image-extract-failed');
    expect(canvases.every((c) => c.width === 0 && c.height === 0)).toBe(true);
  });

  it('长图分条 OCR 每条循环前检查取消信号，取消后立即中止且释放全部画布', async () => {
    const canvases: OffscreenCanvas[] = [];
    const tallPage: PrimitivePage = {
      index: 0,
      width: 220,
      height: 3000,
      rotation: 0,
      ocrApplied: false,
      spans: [],
      images: [],
      segments: [],
      links: [],
      textHealth: {
        charCount: 0,
        printableRatio: 1,
        replacementRatio: 0,
        imageCoverage: 1,
        textCoverage: 0,
        suspicious: false,
        hiddenText: false,
      },
    };
    const stub = makeStubSession(tallPage, canvases);
    vi.spyOn(PdfSession, 'open').mockResolvedValue(stub as unknown as PdfSession);

    const ac = new AbortController();
    let recognizeCalls = 0;

    await expect(
      convert(
        {
          data: new ArrayBuffer(8),
          fileName: 'tall.pdf',
          options: { ...DEFAULT_OPTIONS, output: 'markdown', ocr: 'force', detectTables: false },
          assetBase: 'http://localhost/',
        },
        {
          signal: ac.signal,
          acquireOcrEngine: async () => ({
            warnings: [],
            engine: {
              name: 'mock-ocr',
              async recognize() {
                recognizeCalls++;
                // 第一条完成后触发取消，后续 4 条不得继续执行
                ac.abort();
                return [];
              },
              async terminate() {},
            },
          }),
        },
      ),
    ).rejects.toBeInstanceOf(CancelledError);

    expect(recognizeCalls).toBe(1);
    expect(stub.stripCalls).toBe(1);
    // 整页画布和分条画布都已在 finally 中清零释放
    expect(canvases.length).toBeGreaterThanOrEqual(2);
    expect(canvases.every((c) => c.width === 0 && c.height === 0)).toBe(true);
  });
});

describe('createPaddleEngine 并发模型加载快败清理', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('单侧模型下载快败时立即中止另一侧，跳过过期进度且零 BlobURL 泄漏', async () => {
    const selection = selectPaddleModels('fast', 'zh');
    let recSignal: AbortSignal | undefined;
    let resolveRec!: (res: Response) => void;
    const recDeferred = new Promise<Response>((resolve) => {
      resolveRec = resolve;
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (init?.method === 'HEAD') return Promise.resolve(new Response('', { status: 404 }));
      if (url === selection.det.officialUrl) {
        return Promise.resolve(new Response('server error', { status: 500 }));
      }
      if (url === selection.rec.officialUrl) {
        recSignal = init?.signal ?? undefined;
        return recDeferred;
      }
      return Promise.resolve(new Response('', { status: 404 }));
    });

    const createdUrls: string[] = [];
    const revokedUrls: string[] = [];
    let urlSeq = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      const url = `blob:mock-${++urlSeq}`;
      createdUrls.push(url);
      return url;
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => {
      revokedUrls.push(url);
    });

    const progressKeys: string[] = [];
    await expect(
      createPaddleEngine({
        quality: 'fast',
        language: 'zh',
        assetBase: 'http://localhost/',
        onProgress: (p) => progressKeys.push(p.key),
      }),
    ).rejects.toThrow('HTTP 500');

    // 另一侧 fetch 的 AbortSignal 已被立即中止
    expect(recSignal?.aborted).toBe(true);
    const countAfterFail = progressKeys.length;

    // 即使另一侧仍从缓存或底层异步返回了数据，也不得再发过期进度或泄漏 BlobURL
    resolveRec(
      new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { 'content-length': '4' },
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(progressKeys.length).toBe(countAfterFail);
    expect(createdUrls.filter((u) => !revokedUrls.includes(u))).toEqual([]);
  });

  it('先完成一侧已创建 BlobURL、另一侧随后失败时立即 revoke 全部 BlobURL', async () => {
    const selection = selectPaddleModels('fast', 'zh');
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (init?.method === 'HEAD') return Promise.resolve(new Response('', { status: 404 }));
      if (url === selection.det.officialUrl) {
        return Promise.resolve(
          new Response(new Uint8Array([1, 2, 3]), {
            status: 200,
            headers: { 'content-length': '3' },
          }),
        );
      }
      if (url === selection.rec.officialUrl) {
        return new Promise((resolve) =>
          setTimeout(() => resolve(new Response('boom', { status: 502 })), 15),
        );
      }
      return Promise.resolve(new Response('', { status: 404 }));
    });

    const createdUrls: string[] = [];
    const revokedUrls: string[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      const url = `blob:det-${createdUrls.length + 1}`;
      createdUrls.push(url);
      return url;
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => {
      revokedUrls.push(url);
    });

    await expect(
      createPaddleEngine({
        quality: 'fast',
        language: 'zh',
        assetBase: 'http://localhost/',
      }),
    ).rejects.toThrow('HTTP 502');

    expect(createdUrls).toEqual(['blob:det-1']);
    expect(revokedUrls).toEqual(['blob:det-1']);
  });
});
