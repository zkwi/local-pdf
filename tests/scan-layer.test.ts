import './pdfjs-polyfill.ts';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS } from '../src/core/contracts/options.ts';
import type { PrimitivePage } from '../src/core/contracts/primitives.ts';
import { convert } from '../src/core/converter/convert.ts';
import { analyzeDocument } from '../src/core/layout/analyze.ts';
import { classifyError } from '../src/worker/classify.ts';
import { isScanWithTextLayer } from '../src/core/ocr/engine.ts';
import { normalizeSquashedSpan, PdfSession } from '../src/core/pdf/extractor.ts';
import { span } from './helpers.ts';

const FIXTURE = new URL('./fixtures/scan-text-layer-rot270.pdf', import.meta.url);
const ASSET_BASE = 'http://localhost/';

/** pdf.js 会接管传入的 buffer，每次都新拷一份 */
function fixtureBytes(): ArrayBuffer {
  const buf = readFileSync(FIXTURE);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

describe('normalizeSquashedSpan', () => {
  it('横着的行框、字却是竖的或倒的：按横排处理，字号取行高', () => {
    expect(
      normalizeSquashedSpan(270, { x: 47, y: 50, width: 422, height: 10 }, false, 0.8),
    ).toEqual({ rotation: 0, fontSize: 10, baseline: 58 });
    expect(
      normalizeSquashedSpan(180, { x: 71, y: 17, width: 156, height: 10 }, false, 0.8)?.rotation,
    ).toBe(0);
  });

  it('真正的旋转文字（竖长包围盒）、正常横排和竖排都不动', () => {
    expect(
      normalizeSquashedSpan(90, { x: 10, y: 10, width: 12, height: 200 }, false, 0.8),
    ).toBeNull();
    expect(
      normalizeSquashedSpan(0, { x: 10, y: 10, width: 200, height: 12 }, false, 0.8),
    ).toBeNull();
    expect(
      normalizeSquashedSpan(270, { x: 10, y: 10, width: 200, height: 12 }, true, 0.8),
    ).toBeNull();
  });

  it('文字层全是不可见的时候，连页码这种方块也按横排处理，竖长的仍不动', () => {
    const digit = { x: 24, y: 22, width: 8, height: 9 };
    expect(normalizeSquashedSpan(270, digit, false, 0.8)).toBeNull();
    expect(normalizeSquashedSpan(270, digit, false, 0.8, true)?.rotation).toBe(0);
    expect(
      normalizeSquashedSpan(90, { x: 10, y: 10, width: 12, height: 200 }, false, 0.8, true),
    ).toBeNull();
  });
});

describe('可搜索扫描件：/Rotate 270 的页面、不可见的压扁文字层', () => {
  it('图片输出的越界范围和无效写法必须报错，不能转成全部页', async () => {
    for (const pageRange of ['999', '8-', 'bad']) {
      const error = await convert({
        data: fixtureBytes(),
        fileName: 'scan.pdf',
        options: { ...DEFAULT_OPTIONS, output: 'images', pageRange },
        assetBase: ASSET_BASE,
      }).catch((e: unknown) => e);
      expect(classifyError(error, false).code).toBe('invalid-page-range');
    }
  });
  it('抽取出来是横排小字号，文字层标记为不可见', async () => {
    const session = await PdfSession.open(fixtureBytes(), 'scan.pdf', { assetBase: ASSET_BASE });
    const page = await session.extractPage(0);
    await session.destroy();
    expect(page.rotation).toBe(270);
    expect(page.spans.length).toBeGreaterThanOrEqual(13);
    expect(page.spans.every((s) => s.rotation === 0)).toBe(true);
    expect(Math.max(...page.spans.map((s) => s.fontSize))).toBeLessThan(20);
    // 行高 8 / 9 / 10 全部吸附成同一个字号
    expect(new Set(page.spans.map((s) => s.fontSize)).size).toBe(1);
    expect(page.textHealth.hiddenText).toBe(true);
    expect(page.textHealth.imageCoverage).toBeGreaterThan(0.9);
    expect(isScanWithTextLayer(page)).toBe(true);
  });

  it('整份转换：整页图不保留，文字按段落输出，报告说明原因', async () => {
    const result = await convert({
      data: fixtureBytes(),
      fileName: 'scan.pdf',
      options: { ...DEFAULT_OPTIONS, ocr: 'off' },
      assetBase: ASSET_BASE,
    });
    const page = result.report.pages[0];
    expect(page?.images).toBe(0);
    expect(page?.confidence).toBeLessThan(0.6);
    const review = page?.warnings.find((w) => w.code === 'scan-layout-review');
    expect(review?.params).toEqual({ page: 1, source: 'text-layer' });
    expect(page?.characters).toBeGreaterThan(500);
    expect((page?.paragraphs ?? 0) + (page?.headings ?? 0)).toBeGreaterThanOrEqual(2);
    expect(result.report.warnings.map((w) => w.code)).toContain('scan-text-layer');
    expect(result.outputs[0]?.blob.size).toBeGreaterThan(1000);
  });

  it('纯扫描 OCR 页（原页无文字层）的版面复核警告标记 source=ocr，不误报为扫描文字层', () => {
    const ocrPage: PrimitivePage = {
      index: 0,
      width: 595,
      height: 842,
      rotation: 0,
      ocrApplied: true,
      spans: [span({ text: 'OCR 识别出的正文段落内容', x: 72, baseline: 120 })],
      images: [
        { id: 'bg', pageIndex: 0, isMask: false, bbox: { x: 0, y: 0, width: 595, height: 842 } },
      ],
      segments: [],
      links: [],
      textHealth: {
        charCount: 12,
        printableRatio: 1,
        replacementRatio: 0,
        imageCoverage: 1,
        textCoverage: 0.05,
        suspicious: false,
        hiddenText: false,
      },
    };
    const analyzed = analyzeDocument(
      { metadata: { pageCount: 1, sourceFileName: 'scanned-no-text.pdf' }, pages: [ocrPage] },
      new Map(),
      DEFAULT_OPTIONS,
    ).pages[0];
    expect(analyzed?.warnings.map((w) => w.code)).toContain('ocr-applied');
    const review = analyzed?.warnings.find((w) => w.code === 'scan-layout-review');
    expect(review?.params).toEqual({ page: 1, source: 'ocr' });
  });
});
