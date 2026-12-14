import { describe, expect, it } from 'vitest';
import { interpolate, loadLocale, warningMessageKey } from '../src/i18n/index.tsx';
import { en } from '../src/i18n/messages/en.ts';
import { ja } from '../src/i18n/messages/ja.ts';
import { zhCN } from '../src/i18n/messages/zh-CN.ts';
import type { MessageKey } from '../src/i18n/messages/zh-CN.ts';
import { zhTW } from '../src/i18n/messages/zh-TW.ts';

const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('i18n 文案表', () => {
  it('每种语言的占位符都和简中一致', () => {
    for (const [name, table] of Object.entries({ en, ja, zhTW })) {
      for (const key of Object.keys(zhCN) as MessageKey[]) {
        expect(placeholders(table[key]), `${name}.${key}`).toEqual(placeholders(zhCN[key]));
      }
    }
  });

  it('没有空文案', () => {
    for (const table of [zhCN, en, ja, zhTW]) {
      for (const value of Object.values(table)) expect(value.trim()).not.toBe('');
    }
  });

  it('按选项拼出来的文案键都在（这些地方用了类型断言，编译器查不到）', () => {
    const keys = [
      ...['fit', 'a4', 'letter'].flatMap((v) => [
        `compose.pageSize.${v}`,
        `compose.pageSize.${v}.hint`,
      ]),
      ...['auto', 'portrait', 'landscape'].map((v) => `compose.orientation.${v}`),
      ...['none', 'small', 'normal'].map((v) => `compose.margin.${v}`),
      ...['auto', 'lossless', 'compact'].flatMap((v) => [
        `compose.quality.${v}`,
        `compose.quality.${v}.hint`,
      ]),
      ...['word', 'markdown', 'images', 'compress', 'convert', 'resize'].map((v) => `nav.${v}`),
      ...[
        'local',
        'editable',
        'ocr',
        'free',
        'pdfImages',
        'pdfRange',
        'vector',
        'compose',
        'shrink',
        'batch',
        'markdown',
        'word',
        'write',
        'pages',
        'formats',
        'sizing',
      ].flatMap((v) => [`features.${v}.title`, `features.${v}.body`]),
      ...[1, 2, 3].flatMap((i) => [
        `seo.how.${i}`,
        `seo.how.pdfImages.${i}`,
        `seo.how.topdf.${i}`,
        `seo.how.image.${i}`,
      ]),
      'seo.why.body',
      'seo.why.pdfImages',
      'seo.why.image',
      ...[1, 2, 3, 4, 5, 6].flatMap((i) => [
        `seo.faq.q${i}`,
        `seo.faq.a${i}`,
        `seo.faq.pdfImages.q${i}`,
        `seo.faq.pdfImages.a${i}`,
        `seo.faq.image.q${i}`,
        `seo.faq.image.a${i}`,
      ]),
      'img.summary.svg.one',
      'img.summary.svg.other',
    ];
    for (const table of [zhCN, en, ja, zhTW]) {
      for (const key of keys) expect(Object.hasOwn(table, key), key).toBe(true);
    }
  });

  it('每个警告码和进度键都有文案', () => {
    const codes = [
      'page-extract-failed',
      'page-render-failed',
      'page-render-downscaled',
      'image-extract-failed',
      'operator-list-failed',
      'low-confidence-reading-order',
      'low-confidence-table',
      'ocr-applied',
      'ocr-failed',
      'ocr-skipped',
      'ocr-sparse-kept-image',
      'ocr-model-unverified',
      'markdown-table-html',
      'rotated-text-flattened',
      'vertical-text-flattened',
      'page-limit-exceeded',
      'image-budget-exceeded',
      'scan-text-layer',
      'scan-image-fallback',
      'scan-layout-review',
      'scan-layout-review.ocr',
      'page-size-clamped',
      'no-text-found',
    ];
    for (const code of codes) expect(zhCN).toHaveProperty(`warning.${code}`);
    for (const key of [
      'loading',
      'extracting',
      'ocr-model-download',
      'rendering',
      'ocr',
      'writing-docx',
      'writing-images',
      'completed',
    ]) {
      expect(zhCN).toHaveProperty(`progress.${key}`);
    }
  });
});

describe('interpolate', () => {
  it('替换占位符，缺参数时原样保留', () => {
    expect(interpolate('第 {page} / {total} 页', { page: 2, total: 9 })).toBe('第 2 / 9 页');
    expect(interpolate('{a} {b}', { a: 'x' })).toBe('x {b}');
    expect(interpolate('无占位', undefined)).toBe('无占位');
  });
});

describe('按需加载语言包与术语一致性', () => {
  it('loadLocale 能按需加载全部四种语言并缓存', async () => {
    const loaded = {
      'zh-CN': await loadLocale('zh-CN'),
      'zh-TW': await loadLocale('zh-TW'),
      en: await loadLocale('en'),
      ja: await loadLocale('ja'),
    };
    expect(loaded['zh-CN']).toBe(zhCN);
    expect(loaded['zh-TW']).toBe(zhTW);
    expect(loaded.en).toBe(en);
    expect(loaded.ja).toBe(ja);
    expect(await loadLocale('en')).toBe(en);
  });

  it('日文与繁中常用术语保持统一', () => {
    for (const [key, value] of Object.entries(ja)) {
      expect(value, `ja.${key}`).not.toContain('ブラウザー');
      expect(value, `ja.${key}`).not.toContain('コンピューター');
    }
    for (const [key, value] of Object.entries(zhTW)) {
      expect(value, `zhTW.${key}`).not.toContain('掃描件');
      expect(value, `zhTW.${key}`).not.toContain('示例');
    }
  });

  it('扫描版面复核告警区分「扫描识别」与「扫描文字层」', () => {
    const ocrKey = warningMessageKey({
      code: 'scan-layout-review',
      pageIndex: 0,
      params: { page: 1, source: 'ocr' },
    });
    const layerKey = warningMessageKey({
      code: 'scan-layout-review',
      pageIndex: 0,
      params: { page: 1, source: 'text-layer' },
    });
    expect(ocrKey).toBe('warning.scan-layout-review.ocr');
    expect(layerKey).toBe('warning.scan-layout-review');
    expect(zhCN[ocrKey]).toContain('扫描识别');
    expect(zhCN[ocrKey]).not.toContain('扫描文字层');
    expect(zhCN[layerKey]).toContain('扫描文字层');
    expect(zhTW[ocrKey]).toContain('掃描辨識');
    expect(zhTW[ocrKey]).not.toContain('掃描文字層');
    expect(zhTW[layerKey]).toContain('掃描文字層');
  });
});
