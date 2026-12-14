import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderSitemap, renderToolPage } from '../scripts/prerender-tools.tsx';
import { HOME } from '../src/ui/tools.ts';
import { DEFAULT_OPTIONS } from '../src/core/contracts/options.ts';
import { formatToolDocTitle, joinDescription } from '../src/i18n/index.tsx';
import { en } from '../src/i18n/messages/en.ts';
import { ja } from '../src/i18n/messages/ja.ts';
import { zhCN } from '../src/i18n/messages/zh-CN.ts';
import { zhTW } from '../src/i18n/messages/zh-TW.ts';

const template = readFileSync(new URL('../index.html', import.meta.url), 'utf-8');
const html = renderToolPage(template, HOME, 'en');
const text = html
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replaceAll('&#x27;', "'")
  .replaceAll('&amp;', '&')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ');

describe('index.html 的静态 SEO 内容', () => {
  it('FAQ 问答与英文文案表一字不差', () => {
    for (let i = 1; i <= 6; i++) {
      expect(text).toContain(en[`seo.faq.q${i}` as keyof typeof en]);
      expect(text).toContain(
        en[`seo.faq.a${i}` as keyof typeof en].replace('{limit}', String(DEFAULT_OPTIONS.maxPages)),
      );
    }
  });

  it('三步说明与"为什么本地"也一致', () => {
    for (let i = 1; i <= 3; i++) expect(text).toContain(en[`seo.how.${i}` as keyof typeof en]);
    expect(text).toContain(en['seo.why.body']);
  });

  it('四条卖点与英文文案表一致', () => {
    for (const item of ['local', 'editable', 'ocr', 'free']) {
      expect(text).toContain(en[`features.${item}.title` as keyof typeof en]);
      expect(text).toContain(en[`features.${item}.body` as keyof typeof en]);
    }
  });

  it('首页四种语言的标题和说明来自文案表', () => {
    for (const [locale, table] of [
      ['zh-CN', zhCN],
      ['zh-TW', zhTW],
      ['ja', ja],
      ['en', en],
    ] as const) {
      const page = renderToolPage(template, HOME, locale);
      expect(page).toContain(table['app.docTitle']);
      expect(page).toContain(table['tool.pdf-to-word.lede']);
    }
  });

  it('每种语言都有 hreflang，且有 x-default 和 canonical', () => {
    for (const code of ['x-default', 'en', 'zh-Hans', 'zh-Hant', 'ja']) {
      expect(html).toContain(`hreflang="${code}"`);
    }
    expect(html).toContain('rel="canonical"');
    expect(html).toContain('property="og:title"');
    expect(html).toContain('property="og:locale"');
    expect(html).toContain('property="og:image:alt"');
    expect(html).toContain('content="' + en['meta.imageAlt'] + '"');
  });

  it('meta description 与 og:description 均与英文文案表一致，且声明深浅色 theme-color', () => {
    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/);
    const ogDescMatch = html.match(/<meta\s+property="og:description"\s+content="([^"]*)"/);
    expect(descMatch?.[1]).toBe(en['meta.description']);
    expect(ogDescMatch?.[1]).toBe(en['meta.description']);
    expect(html).toContain('name="theme-color"');
    expect(html).toContain('media="(prefers-color-scheme: light)"');
    expect(html).toContain('media="(prefers-color-scheme: dark)"');
  });

  it('CJK 描述拼接不在句号后多出空格，日文标题按首字符决定空格', () => {
    expect(
      joinDescription('zh-CN', zhCN['tool.pdf-to-markdown.lede'], zhCN['meta.suffix']),
    ).not.toContain('。 ');
    expect(
      joinDescription('zh-TW', zhTW['tool.pdf-to-markdown.lede'], zhTW['meta.suffix']),
    ).not.toContain('。 ');
    expect(joinDescription('ja', ja['tool.pdf-to-markdown.lede'], ja['meta.suffix'])).not.toContain(
      '。 ',
    );
    expect(joinDescription('en', en['tool.pdf-to-markdown.lede'], en['meta.suffix'])).toBe(
      `${en['tool.pdf-to-markdown.lede']} ${en['meta.suffix']}`,
    );

    expect(formatToolDocTitle('ja', ja['tool.docTitle'], ja['tool.compress-images.title'])).toBe(
      'ブラウザで画像を圧縮 · Local PDF',
    );
    expect(formatToolDocTitle('ja', ja['tool.docTitle'], ja['tool.images-to-pdf.title'])).toBe(
      'ブラウザで画像 → PDF · Local PDF',
    );
    expect(formatToolDocTitle('ja', ja['tool.docTitle'], ja['tool.pdf-to-markdown.title'])).toBe(
      'ブラウザで PDF → Markdown · Local PDF',
    );
  });
});

describe('robots 与 sitemap', () => {
  it('sitemap 列出四种语言，robots 指向 sitemap', () => {
    const sitemap = renderSitemap();
    expect(sitemap.match(/<loc>/g)).toHaveLength(36);
    const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf-8');
    expect(robots).toContain('Sitemap: https://localpdfconverter.com/sitemap.xml');
  });
});
