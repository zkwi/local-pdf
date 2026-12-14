import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { prerenderDist, renderSitemap, renderToolPage } from '../scripts/prerender-tools.tsx';
import { en } from '../src/i18n/messages/en.ts';
import { ja } from '../src/i18n/messages/ja.ts';
import { zhCN } from '../src/i18n/messages/zh-CN.ts';
import { zhTW } from '../src/i18n/messages/zh-TW.ts';
import { SITE } from '../src/site.ts';
import { TOOLS } from '../src/ui/tools.ts';

const template = readFileSync(new URL('../index.html', import.meta.url), 'utf-8');
const languages = ['en', 'zh-CN', 'zh-TW', 'ja'] as const;
const tables = { en, 'zh-CN': zhCN, 'zh-TW': zhTW, ja };
const codes = { en: 'en', 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant', ja: 'ja' };
const chunks = Object.fromEntries(languages.map((l) => [l, 'assets/' + l + '-test.js']));
const plain = (html: string) =>
  html
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"');

describe('四种语言的静态工具页', () => {
  it('36 个独立地址各自有标题、描述、主标题、可抓取链接和对应的 JSON-LD', () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const locale of languages) {
      const messages = tables[locale];
      const prefix = locale === 'en' ? './' : '../' + locale + '/';
      for (const tool of TOOLS) {
        const page = renderToolPage(template, tool, locale, chunks);
        const url = SITE.origin + '/' + (locale === 'en' ? '' : locale + '/') + tool.slug;
        expect(page).toContain('<html lang="' + locale + '">');
        expect(page.match(/<h1\b/g)).toHaveLength(1);
        expect(page).toContain(
          '>' + messages[('tool.' + tool.id + '.title') as keyof typeof messages] + '</h1>',
        );
        expect(page).toContain('rel="canonical" href="' + url + '"');
        expect(page).toContain('property="og:url" content="' + url + '"');
        expect(page).not.toContain('name="robots"');
        expect(page).not.toContain('undefined');
        const title = page.match(/<title>(.*?)<\/title>/)![1];
        const desc = page.match(/name="description" content="([^"]+)"/)![1];
        titles.add(title);
        descriptions.add(desc);
        expect(page).toContain('property="og:title" content="' + title + '"');
        expect(page).toContain('property="og:description" content="' + desc + '"');
        expect(page.match(/property="og:locale:alternate"/g)).toHaveLength(3);
        for (const other of TOOLS) expect(page).toContain('href="' + prefix + other.slug + '"');
        const ld = page.match(/<script type="application\/ld\+json">(.*?)<\/script>/g)!;
        expect(ld).toHaveLength(1);
        const graph = JSON.parse(ld[0].replace(/<\/?script[^>]*>/g, ''))['@graph'];
        expect(graph[0]).toMatchObject({
          '@type': 'WebApplication',
          url,
          description: plain(desc),
          inLanguage: locale,
          softwareVersion: SITE.version,
        });
        const questions = graph[1].mainEntity;
        expect(questions).toHaveLength(6);
        const visible = plain(page.split('<script type="application/ld+json">')[0]);
        for (const question of questions) {
          expect(visible).toContain('<summary>' + question.name + '</summary>');
          expect(visible).toContain('<p>' + question.acceptedAnswer.text + '</p>');
        }
        expect(page).toContain(messages['seo.how.title']);
        expect(page).toContain(messages['seo.why.title']);
      }
    }
    expect(titles.size).toBe(36);
    expect(descriptions.size).toBe(36);
  });

  it('站点地图列出所有规范地址，每页都回链到包括自己在内的全部语言', () => {
    const sitemap = renderSitemap();
    const entries = sitemap.match(/<url>[\s\S]*?<\/url>/g)!;
    expect(entries).toHaveLength(36);
    expect(sitemap).not.toContain('?lang=');
    for (const tool of TOOLS) {
      const url = (lang: string) =>
        SITE.origin + '/' + (lang === 'en' ? '' : lang + '/') + tool.slug;
      for (const locale of languages) {
        const page = renderToolPage(template, tool, locale);
        const matching = entries.filter((entry) =>
          entry.includes('<loc>' + url(locale) + '</loc>'),
        );
        expect(matching).toHaveLength(1);
        for (const alternate of [...languages, 'x-default'] as const) {
          const code = alternate === 'x-default' ? alternate : codes[alternate];
          const target = url(alternate === 'x-default' ? 'en' : alternate);
          const link = 'hreflang="' + code + '" href="' + target + '"';
          expect(matching[0]).toContain(link);
          expect(page).toContain(link);
        }
      }
    }
  });

  it('输出 36 个可部署的页面，子目录资源相对寻址，深层 404 用绝对资源路径', () => {
    const dir = mkdtempSync(join(tmpdir(), 'localpdf-prerender-'));
    const built = template
      .replace('/src/main.tsx', './assets/main.js')
      .replace('</head>', '<link rel="stylesheet" href="./assets/style.css" /></head>');
    try {
      writeFileSync(join(dir, 'index.html'), built);
      prerenderDist(dir, chunks);
      const check = (path: string, root: string) => {
        const page = readFileSync(join(dir, path), 'utf-8');
        expect(page).toContain('src="' + root + 'assets/main.js"');
        expect(page).toContain('href="' + root + 'assets/style.css"');
        expect(page).toContain('href="' + root + 'favicon.svg"');
        for (const lang of languages) expect(page).toContain('"' + root + chunks[lang] + '"');
        return page;
      };
      for (const locale of languages) {
        for (const tool of TOOLS) {
          const sub = locale === 'en' ? '' : locale + '/';
          check(sub + (tool.slug || 'index') + '.html', sub ? '../' : './');
        }
      }
      expect(check('404.html', '/')).toContain('name="robots" content="noindex"');
      expect(readFileSync(join(dir, 'sitemap.xml'), 'utf8')).toBe(renderSitemap());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
