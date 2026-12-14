import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderSitemap, renderToolPage } from '../scripts/prerender-tools.tsx';
import { en } from '../src/i18n/messages/en.ts';
import { ja } from '../src/i18n/messages/ja.ts';
import { zhCN } from '../src/i18n/messages/zh-CN.ts';
import { zhTW } from '../src/i18n/messages/zh-TW.ts';
import { HOME, TOOLS } from '../src/ui/tools.ts';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf-8');
const slugs = TOOLS.map((tool) => tool.slug).filter((slug) => slug !== '');

describe('工具清单各处一致', () => {
  it('sitemap 收录每个工具页', () => {
    const sitemap = renderSitemap();
    for (const slug of slugs) {
      expect(sitemap, slug).toContain(`<loc>https://localpdfconverter.com/${slug}</loc>`);
    }
  });

  it('index.html 的静态内容链到每个工具页', () => {
    const html = renderToolPage(read('../index.html'), HOME, 'en');
    for (const slug of slugs) expect(html, slug).toContain(`href="./${slug}"`);
  });

  it('每个工具在四种语言里都有标题和说明', () => {
    for (const table of [zhCN, zhTW, en, ja]) {
      for (const tool of TOOLS) {
        expect(Object.hasOwn(table, `tool.${tool.id}.title`), tool.id).toBe(true);
        expect(Object.hasOwn(table, `tool.${tool.id}.lede`), tool.id).toBe(true);
      }
    }
  });

  it('每个工具都在导航里有自己的分组，且 pdf-to-images 有专属静态文案键', () => {
    for (const group of ['from-pdf', 'to-pdf', 'image']) {
      expect(TOOLS.filter((tool) => tool.group === group).length, group).toBe(3);
    }
    for (const table of [zhCN, zhTW, en, ja]) {
      expect(Object.hasOwn(table, 'features.pdfImages.title')).toBe(true);
      expect(Object.hasOwn(table, 'features.pdfRange.title')).toBe(true);
      expect(Object.hasOwn(table, 'seo.why.pdfImages')).toBe(true);
    }
  });
});
