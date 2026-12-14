/**
 * 构建时沿用工具注册表、四种语言和页面组件生成静态 HTML，不用再解析和替换英文正文。
 * Cloudflare 将 /ja/ 映射到 ja/index.html，将 /ja/word-to-pdf 映射到 ja/word-to-pdf.html。
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Plugin } from 'vite';
import { I18nProvider, LOCALES } from '../src/i18n/index.tsx';
import type { Locale, Messages } from '../src/i18n/index.tsx';
import { en } from '../src/i18n/messages/en.ts';
import { ja } from '../src/i18n/messages/ja.ts';
import { zhCN } from '../src/i18n/messages/zh-CN.ts';
import { zhTW } from '../src/i18n/messages/zh-TW.ts';
import { SITE } from '../src/site.ts';
import { Features } from '../src/ui/Features.tsx';
import { Logo } from '../src/ui/Logo.tsx';
import { parsePath, toolPath } from '../src/ui/router.ts';
import { alternates, LANGUAGES, OG_LOCALE, pageMeta, pageUrl } from '../src/ui/seo.ts';
import { SeoContent } from '../src/ui/SeoContent.tsx';
import { ToolNav } from '../src/ui/ToolNav.tsx';
import { HOME, TOOLS } from '../src/ui/tools.ts';
import type { Tool } from '../src/ui/tools.ts';

const tables: Record<Locale, Messages> = { en, ja, 'zh-CN': zhCN, 'zh-TW': zhTW };

export function renderToolPage(
  html: string,
  tool: Tool,
  locale: Locale,
  chunks?: Record<string, string>,
  notFound = false,
): string {
  const messages = tables[locale];
  const meta = pageMeta(tool, locale, (key) => messages[key]);
  const root = notFound ? '/' : locale === 'en' ? './' : '../';
  const head = renderToStaticMarkup(
    <>
      <title>{meta.title}</title>
      <meta name="description" content={meta.description} />
      {notFound && <meta name="robots" content="noindex" />}
      <link rel="canonical" href={meta.url} />
      {alternates(tool).map(({ lang, url }) => (
        <link key={lang} rel="alternate" hrefLang={lang} href={url} />
      ))}
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="Local PDF" />
      <meta property="og:url" content={meta.url} />
      <meta property="og:title" content={meta.title} />
      <meta property="og:description" content={meta.description} />
      <meta property="og:image" content={SITE.origin + '/og.png'} />
      <meta property="og:image:width" content="1280" />
      <meta property="og:image:height" content="640" />
      <meta
        property="og:image:alt"
        content="Local PDF: 9 PDF &amp; image tools, entirely in your browser"
      />
      <meta property="og:locale" content={OG_LOCALE[locale]} />
      {LANGUAGES.filter((lang) => lang !== locale).map((lang) => (
        <meta key={lang} property="og:locale:alternate" content={OG_LOCALE[lang]} />
      ))}
      <meta name="twitter:card" content="summary_large_image" />
    </>,
  );
  const body = renderToStaticMarkup(
    <I18nProvider initialLocale={locale} initialMessages={messages}>
      <div className="app prerender">
        <header className="masthead">
          <div className="masthead__brand">
            <Logo size={36} />
            <span className="masthead__name">Local PDF</span>
          </div>
          <nav className="masthead__actions" aria-label={messages['app.language']}>
            {LOCALES.map(({ value, label }) => (
              <a key={value} href={toolPath(tool, value, root)} lang={value}>
                {label}
              </a>
            ))}
          </nav>
        </header>
        <ToolNav active={tool} root={root} />
        <main className="main">
          <section className="hero">
            <h1 className="hero__title">{meta.heading}</h1>
            <p className="hero__lede">{meta.lede}</p>
            <div className="panel prerender__status">
              <noscript>{messages['app.noScript']}</noscript>
              <a className="link" href={toolPath(tool, locale, root)}>
                {messages['app.loading']}
              </a>
            </div>
          </section>
          <Features tool={tool} />
          <SeoContent tool={tool} description={meta.description} />
        </main>
        <footer className="footer">
          <a href={SITE.repo}>
            {messages['footer.source']} · {messages['footer.license']}
          </a>
        </footer>
      </div>
    </I18nProvider>,
  );
  const files = chunks && Object.fromEntries(LANGUAGES.map((lang) => [lang, root + chunks[lang]]));
  return html
    .replace('<html lang="en">', `<html lang="${locale}">`)
    .replace(/(\b(?:src|href)=")\.\//g, '$1' + root)
    .replace('<title>Local PDF</title>', () => head.replaceAll('hrefLang=', 'hreflang='))
    .replace('var files = null;', () => `var files = ${JSON.stringify(files ?? null)};`)
    .replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
}

export function renderSitemap(): string {
  const urls = TOOLS.flatMap((tool) => {
    const links = alternates(tool)
      .map(({ lang, url }) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${url}" />`)
      .join('\n');
    return LANGUAGES.map(
      (locale) => `  <url>\n    <loc>${pageUrl(tool, locale)}</loc>\n${links}\n  </url>`,
    );
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
}

export function prerenderDist(dir: string, chunks: Record<string, string>): void {
  const template = readFileSync(join(dir, 'index.html'), 'utf-8');
  if (
    !template.includes('<div id="root"></div>') ||
    !template.includes('<title>Local PDF</title>')
  ) {
    throw new Error('index.html 缺少预渲染入口');
  }
  for (const locale of LANGUAGES) {
    if (!chunks[locale]) throw new Error(`找不到 ${locale} 语言包`);
    for (const tool of TOOLS) {
      const path = join(dir, toolPath(tool, locale, '') + (tool.slug ? '.html' : 'index.html'));
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, renderToolPage(template, tool, locale, chunks));
    }
  }
  writeFileSync(join(dir, '404.html'), renderToolPage(template, HOME, 'en', chunks, true));
  writeFileSync(join(dir, 'sitemap.xml'), renderSitemap());
}

export function prerenderTools(): Plugin {
  return {
    name: 'local-pdf-prerender',
    enforce: 'post',
    transformIndexHtml(html, ctx) {
      if (!ctx.server) return;
      const route = parsePath(ctx.path, '/');
      return renderToolPage(html, route.tool, route.locale ?? 'en');
    },
    writeBundle(options, bundle) {
      if (!options.dir || !bundle['index.html']) return;
      const chunks: Record<string, string> = {};
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        const locale = chunk.facadeModuleId?.match(/\/i18n\/messages\/([^/]+)\.ts$/)?.[1];
        if (locale) chunks[locale] = chunk.fileName;
      }
      prerenderDist(options.dir, chunks);
    },
  };
}
