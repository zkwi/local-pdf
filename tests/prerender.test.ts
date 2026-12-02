import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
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
      const title = en['tool.docTitle'].replace('{tool}', toolTitle);
      const description = `${en[`tool.${slug}.lede` as keyof typeof en]} ${en['meta.suffix']}`;
      expect(page).toContain(`<title>${title}</title>`);
      expect(page).toContain(`content="${description}"`);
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
        const localTitle = table['tool.docTitle'].replace(
          '{tool}',
          table[`tool.${slug}.title` as keyof typeof table],
        );
        expect(page, `${slug} ${locale}`).toContain(`'${localTitle}'`);
      }
      // 首页专属的标题不能残留
      expect(page).not.toContain(en['app.docTitle']);
      expect(page).not.toContain(zhCN['app.docTitle']);
    }
  });

  it('每个工具页的静态卖点、三步说明、Why 与 FAQ 均按工具组替换', () => {
    for (const tool of TOOLS) {
      if (tool.slug === '') continue;
      expect(TOOL_GROUP[tool.slug], tool.slug).toBe(tool.group);
    }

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
});
