import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatToolDocTitle, joinDescription } from '../src/i18n/index.tsx';
import { en } from '../src/i18n/messages/en.ts';
import { ja } from '../src/i18n/messages/ja.ts';
import { zhCN } from '../src/i18n/messages/zh-CN.ts';
import { zhTW } from '../src/i18n/messages/zh-TW.ts';
import {
  LOCALES,
  TOOL_GROUP,
  TOOL_SLUGS,
  extractMessages,
  loadMessages,
  prerenderDist,
  render404Page,
  renderToolPage,
} from '../scripts/prerender-tools.mjs';
import { TOOLS } from '../src/ui/tools.ts';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf-8');
const tables = { en, 'zh-CN': zhCN, 'zh-TW': zhTW, ja } as const;
const messages = Object.fromEntries(LOCALES.map((locale) => [locale, loadMessages(locale)]));

describe('工具页静态 HTML', () => {
  it('从文案表源码读出的值和真正的表一致', () => {
    for (const locale of LOCALES) {
      const table = tables[locale as keyof typeof tables] as Record<string, string>;
      for (const [key, value] of Object.entries(messages[locale])) {
        expect(value, `${locale}.${key}`).toBe(table[key]);
      }
    }
  });

  it('能处理换行、双引号和转义引号', () => {
    const source = `
  'a.one': 'plain',
  'a.two':
    "with 'single' quotes",
  'a.three': 'it\\'s escaped',
`;
    expect(extractMessages(source, ['a.one', 'a.two', 'a.three'])).toEqual({
      'a.one': 'plain',
      'a.two': "with 'single' quotes",
      'a.three': "it's escaped",
    });
  });

  it('每个工具页有自己的标题、描述、canonical、hreflang、h1 和启动脚本标题', () => {
    for (const slug of TOOL_SLUGS) {
      const page = renderToolPage(html, slug, messages);
      const toolTitle = en[`tool.${slug}.title` as keyof typeof en];
      const title = formatToolDocTitle('en', en['tool.docTitle'], toolTitle);
      const description = joinDescription(
        'en',
        en[`tool.${slug}.lede` as keyof typeof en],
        en['meta.suffix'],
      );
      expect(page).toContain(`<title>${title}</title>`);
      const descMatch = page.match(/<meta\s+name="description"\s+content="([^"]*)"/);
      const ogDescMatch = page.match(/<meta\s+property="og:description"\s+content="([^"]*)"/);
      expect(descMatch?.[1], `${slug} meta description`).toBe(description);
      expect(ogDescMatch?.[1], `${slug} og:description`).toBe(description);
      expect(page).toContain(
        `<link rel="canonical" href="https://localpdfconverter.com/${slug}" />`,
      );
      expect(page).toContain(`hreflang="x-default" href="https://localpdfconverter.com/${slug}"`);
      expect(page).toContain(
        `hreflang="zh-Hans" href="https://localpdfconverter.com/${slug}?lang=zh-CN"`,
      );
      expect(page).toContain(
        `<meta property="og:url" content="https://localpdfconverter.com/${slug}" />`,
      );
      expect(page).toContain(`<h1>${toolTitle}</h1>`);
      for (const locale of ['zh-CN', 'zh-TW', 'ja'] as const) {
        const table = tables[locale];
        const localTitle = formatToolDocTitle(
          locale,
          table['tool.docTitle'],
          table[`tool.${slug}.title` as keyof typeof table],
        );
        expect(page, `${slug} ${locale}`).toContain(`'${localTitle}'`);
      }
      // 首页专属的标题不能残留
      expect(page).not.toContain(en['app.docTitle']);
      expect(page).not.toContain(zhCN['app.docTitle']);
    }

    // 日文启动脚本中，汉字开头的工具名在「で」后不多插空格
    const compressPage = renderToolPage(html, 'compress-images', messages);
    expect(compressPage).toContain("'ブラウザで画像を圧縮 · Local PDF'");
    expect(compressPage).not.toContain('ブラウザで 画像を圧縮');
    const mdPage = renderToolPage(html, 'pdf-to-markdown', messages);
    expect(mdPage).toContain("'ブラウザで PDF → Markdown · Local PDF'");

    // CJK 描述拼接不在句号后插入空格
    expect(
      joinDescription('zh-CN', zhCN['tool.pdf-to-images.lede'], zhCN['meta.suffix']),
    ).not.toContain('。 ');
    expect(joinDescription('ja', ja['tool.pdf-to-images.lede'], ja['meta.suffix'])).not.toContain(
      '。 ',
    );
  });

  it('每个工具页的静态卖点、三步说明、Why 与 FAQ 均按工具变体替换', () => {
    for (const tool of TOOLS) {
      if (tool.slug === '') continue;
      expect(TOOL_GROUP[tool.slug], tool.slug).toBe(tool.group);
    }

    const pdfImagesPage = renderToolPage(html, 'pdf-to-images', messages);
    expect(pdfImagesPage).toContain(en['features.pdfImages.title']);
    expect(pdfImagesPage).toContain(en['features.pdfRange.title']);
    expect(pdfImagesPage).toContain(en['seo.how.pdfImages.2']);
    expect(pdfImagesPage).toContain(en['seo.how.pdfImages.3']);
    expect(pdfImagesPage).toContain(en['seo.why.pdfImages']);
    expect(pdfImagesPage).toContain(en['seo.faq.pdfImages.q3']);
    expect(pdfImagesPage).toContain(en['seo.faq.pdfImages.q4']);
    expect(pdfImagesPage).toContain(en['seo.faq.pdfImages.a5']);
    // PDF 转图片页不能残留 Word/Markdown/OCR 错配文案
    expect(pdfImagesPage).not.toContain(en['features.editable.title']);
    expect(pdfImagesPage).not.toContain(en['features.ocr.title']);
    expect(pdfImagesPage).not.toContain(en['seo.how.3']);
    expect(pdfImagesPage).not.toContain(en['seo.faq.q4']);

    const imgPage = renderToolPage(html, 'compress-images', messages);
    expect(imgPage).toContain(en['features.shrink.title']);
    expect(imgPage).toContain(en['features.batch.title']);
    expect(imgPage).toContain(en['seo.how.image.1']);
    expect(imgPage).toContain(en['seo.how.image.2']);
    expect(imgPage).toContain(en['seo.why.image']);
    expect(imgPage).toContain(en['seo.faq.image.q1']);
    expect(imgPage).toContain(en['seo.faq.image.a4']);
    // PDF 专属的静态正文不能残留在图片工具页里
    expect(imgPage).not.toContain(en['features.editable.title']);
    expect(imgPage).not.toContain(en['seo.faq.q3']);
    expect(imgPage).not.toContain(en['seo.how.1']);

    const toPdfPage = renderToolPage(html, 'word-to-pdf', messages);
    expect(toPdfPage).toContain(en['features.vector.title']);
    expect(toPdfPage).toContain(en['features.compose.title']);
    expect(toPdfPage).toContain(en['seo.how.topdf.1']);
    expect(toPdfPage).toContain(en['seo.why.body']);
    expect(toPdfPage).toContain(en['seo.faq.q6']);
    expect(toPdfPage).not.toContain(en['features.editable.title']);
    expect(toPdfPage).not.toContain(en['seo.how.1']);
  });

  it('404.html 将静态资源改写为根路径 /assets/ 与 /favicon.svg，工具页仍保留 ./assets/', () => {
    const builtHtml = html.replace(
      '<script type="module" src="/src/main.tsx"></script>',
      '<script type="module" crossorigin src="./assets/index-test.js"></script>\n    <link rel="stylesheet" crossorigin href="./assets/index-test.css" />',
    );
    const notFound = render404Page(builtHtml);
    expect(notFound).toContain('href="/favicon.svg"');
    expect(notFound).toContain('src="/assets/index-test.js"');
    expect(notFound).toContain('href="/assets/index-test.css"');
    expect(notFound).not.toContain('./assets/');
    expect(notFound).not.toContain('./favicon.svg');

    const dir = mkdtempSync(join(tmpdir(), 'localpdf-prerender-'));
    try {
      writeFileSync(join(dir, 'index.html'), builtHtml);
      prerenderDist(dir);
      const written404 = readFileSync(join(dir, '404.html'), 'utf-8');
      expect(written404).toContain('src="/assets/index-test.js"');
      expect(written404).toContain('href="/assets/index-test.css"');
      expect(written404).toContain('href="/favicon.svg"');
      expect(written404).not.toContain('./assets/');

      for (const slug of TOOL_SLUGS) {
        const toolHtml = readFileSync(join(dir, `${slug}.html`), 'utf-8');
        expect(toolHtml, `${slug}.html js`).toContain('src="./assets/index-test.js"');
        expect(toolHtml, `${slug}.html css`).toContain('href="./assets/index-test.css"');
        expect(toolHtml, `${slug}.html icon`).toContain('href="./favicon.svg"');
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
