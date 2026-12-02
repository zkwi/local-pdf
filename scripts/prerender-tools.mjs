/**
 * 构建后为每个工具页生成自己的静态 HTML：dist/word-to-pdf.html 等。
 * 单页应用只有一份 index.html，不跑 JS 的爬虫在 /word-to-pdf 看到的还是首页的标题和描述。
 * 这里把标题、描述、canonical、hreflang、Open Graph、首屏 h1、卖点/三步/Why/FAQ 正文和启动脚本里的多语言标题
 * 都按对应工具（及工具组）替换，避免无 JS 静态页和 React 激活后的文案矛盾。
 * Cloudflare 静态资源默认把 /word-to-pdf 映射到 word-to-pdf.html，其他静态托管大多同理；
 * 映射不上的托管仍然回落到 index.html，应用照常工作。
 * 另外生成 404.html（仅将静态资源相对路径重写为根路径）：Cloudflare 对未知路径（含带尾斜杠或深层路径）返回 404 状态时用它，应用照常加载。
 * 文案直接从 src/i18n/messages/ 的四张表读，tests/prerender.test.ts 核对读出来的值和表一致。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const SITE_URL = 'https://localpdfconverter.com/';

/** 首页就是 PDF 转 Word，index.html 本身，不用再生成 */
export const TOOL_SLUGS = [
  'pdf-to-markdown',
  'pdf-to-images',
  'word-to-pdf',
  'markdown-to-pdf',
  'images-to-pdf',
  'compress-images',
  'convert-images',
  'resize-images',
];

/** 每个工具页对应的分组：与 src/ui/tools.ts 保持一致 */
export const TOOL_GROUP = {
  'pdf-to-markdown': 'from-pdf',
  'pdf-to-images': 'from-pdf',
  'word-to-pdf': 'to-pdf',
  'markdown-to-pdf': 'to-pdf',
  'images-to-pdf': 'to-pdf',
  'compress-images': 'image',
  'convert-images': 'image',
  'resize-images': 'image',
};

/** 工具页的内容变体：pdf-to-images 与 Word/Markdown 转出区分开，避免静态文案错配 */
export function contentVariant(slug) {
  const group = TOOL_GROUP[slug];
  if (group === undefined) throw new Error(`未知工具：${slug}`);
  return slug === 'pdf-to-images' ? 'pdf-to-images' : group;
}

/** 与 src/ui/Features.tsx 保持一致 */
const VARIANT_FEATURES = {
  'from-pdf': ['local', 'editable', 'ocr', 'free'],
  'pdf-to-images': ['local', 'pdfImages', 'pdfRange', 'free'],
  'to-pdf': ['local', 'vector', 'compose', 'free'],
  image: ['local', 'shrink', 'batch', 'free'],
};

const VARIANT_STEPS_PREFIX = {
  'from-pdf': 'seo.how',
  'pdf-to-images': 'seo.how.pdfImages',
  'to-pdf': 'seo.how.topdf',
  image: 'seo.how.image',
};

const ALL_FEATURE_KEYS = [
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
];
const STEP_COUNT = 3;
const FAQ_COUNT = 6;

export const LOCALES = ['en', 'zh-CN', 'zh-TW', 'ja'];

/** 与 src/i18n/index.tsx 保持一致：英文句间用空格，中日文句末已有全角句号不插空格 */
export function joinDescription(locale, lede, suffix) {
  return locale === 'en' ? `${lede} ${suffix}` : `${lede}${suffix}`;
}

/** 与 src/i18n/index.tsx 保持一致：日文工具名以 ASCII 开头时在「で」后留半角空格，假名/汉字开头紧接 */
export function formatToolDocTitle(locale, template, toolTitle) {
  const title = locale === 'ja' && /^[A-Za-z0-9]/.test(toolTitle) ? ` ${toolTitle}` : toolTitle;
  return template.replace('{tool}', title);
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');

/** 从文案表源码里取若干键的值。表是 `'key': 'value'` 的对象字面量，值可能换行、可能用双引号。 */
export function extractMessages(source, keys) {
  const out = {};
  for (const key of keys) {
    const re = new RegExp(`'${escapeRegExp(key)}':\\s*(['"])((?:\\\\.|(?!\\1)[^\\\\])*)\\1`);
    const match = re.exec(source);
    if (match === null) throw new Error(`文案表里没有 ${key}`);
    out[key] = match[2].replace(/\\(['"\\])/g, '$1');
  }
  return out;
}

export function loadMessages(locale) {
  const source = readFileSync(join(root, 'src', 'i18n', 'messages', `${locale}.ts`), 'utf-8');
  const keys = [
    'tool.docTitle',
    'meta.suffix',
    ...TOOL_SLUGS.flatMap((slug) => [`tool.${slug}.title`, `tool.${slug}.lede`]),
    ...ALL_FEATURE_KEYS.flatMap((item) => [`features.${item}.title`, `features.${item}.body`]),
    ...['seo.how', 'seo.how.pdfImages', 'seo.how.topdf', 'seo.how.image'].flatMap((prefix) =>
      Array.from({ length: STEP_COUNT }, (_, i) => `${prefix}.${i + 1}`),
    ),
    'seo.why.body',
    'seo.why.pdfImages',
    'seo.why.image',
    ...['seo.faq.', 'seo.faq.pdfImages.', 'seo.faq.image.'].flatMap((prefix) =>
      Array.from({ length: FAQ_COUNT }, (_, i) => [
        `${prefix}q${i + 1}`,
        `${prefix}a${i + 1}`,
      ]).flat(),
    ),
  ];
  return extractMessages(source, keys);
}

const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const text = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const js = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

/** 把首页的 HTML 改成某个工具页的；messages 是四种语言各自 loadMessages 的结果 */
export function renderToolPage(html, slug, messages) {
  const en = messages.en;
  const variant = contentVariant(slug);
  const title = formatToolDocTitle('en', en['tool.docTitle'], en[`tool.${slug}.title`]);
  const description = joinDescription('en', en[`tool.${slug}.lede`], en['meta.suffix']);
  const url = `${SITE_URL}${slug}`;
  let out = html;
  const replace = (pattern, replacement) => {
    if (!pattern.test(out)) throw new Error(`${slug}: index.html 里找不到 ${pattern}`);
    out = out.replace(pattern, replacement);
  };

  replace(/<title>[^<]*<\/title>/, `<title>${text(title)}</title>`);
  replace(/(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${attr(description)}$2`);
  replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`);
  // hreflang：路径换成工具页，各语言保留自己的 ?lang=
  replace(
    /(<link rel="alternate" hreflang="[^"]+" href=")([^"]*)(")/g,
    (_match, before, href, after) => {
      const lang = new URL(href).searchParams.get('lang');
      return `${before}${url}${lang === null ? '' : `?lang=${lang}`}${after}`;
    },
  );
  replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`);
  replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${attr(title)}$2`);
  replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/, `$1${attr(description)}$2`);
  // 首屏静态内容：h1、描述、卖点、三步说明、Why 和 FAQ 按工具变体同步替换
  replace(/<h1>[^<]*<\/h1>/, `<h1>${text(en[`tool.${slug}.title`])}</h1>`);
  replace(/(<h1>[^<]*<\/h1>\s*<p>)[^<]*(<\/p>)/, `$1${text(description)}$2`);

  const featuresHtml = VARIANT_FEATURES[variant]
    .map(
      (item) =>
        `<li><strong>${text(en[`features.${item}.title`])}.</strong> ${text(en[`features.${item}.body`])}</li>`,
    )
    .join('\n          ');
  replace(
    /(<h2>Why Local PDF<\/h2>\s*<ul>)[\s\S]*?(<\/ul>)/,
    `$1\n          ${featuresHtml}\n        $2`,
  );

  const stepPrefix = VARIANT_STEPS_PREFIX[variant];
  const stepsHtml = Array.from(
    { length: STEP_COUNT },
    (_, i) => `<li>${text(en[`${stepPrefix}.${i + 1}`])}</li>`,
  ).join('\n          ');
  replace(
    /(<h2>How it works<\/h2>\s*<ol>)[\s\S]*?(<\/ol>)/,
    `$1\n          ${stepsHtml}\n        $2`,
  );

  const whyKey =
    variant === 'image'
      ? 'seo.why.image'
      : variant === 'pdf-to-images'
        ? 'seo.why.pdfImages'
        : 'seo.why.body';
  replace(/(<h2>Why convert locally<\/h2>\s*<p>)[\s\S]*?(<\/p>)/, `$1${text(en[whyKey])}$2`);

  const faqPrefix =
    variant === 'image'
      ? 'seo.faq.image.'
      : variant === 'pdf-to-images'
        ? 'seo.faq.pdfImages.'
        : 'seo.faq.';
  const faqHtml = Array.from(
    { length: FAQ_COUNT },
    (_, i) =>
      `<dt>${text(en[`${faqPrefix}q${i + 1}`])}</dt>\n          <dd>${text(en[`${faqPrefix}a${i + 1}`])}</dd>`,
  ).join('\n          ');
  replace(
    /(<h2>Frequently asked questions<\/h2>\s*<dl>)[\s\S]*?(<\/dl>)/,
    `$1\n          ${faqHtml}\n        $2`,
  );

  // 启动脚本里 React 接管前显示的中文、日文标题和标语
  for (const locale of LOCALES.filter((l) => l !== 'en')) {
    const m = messages[locale];
    const localTitle = formatToolDocTitle(locale, m['tool.docTitle'], m[`tool.${slug}.title`]);
    replace(
      new RegExp(`((?:'${locale}'|${locale}): \\[\\s*)'[^']*',(\\s*)'[^']*',`),
      `$1'${js(localTitle)}',$2'${js(m[`tool.${slug}.lede`])}',`,
    );
  }
  return out;
}

/**
 * 404.html 会由托管平台在任意深度的未知路径（如 /nonexistent-path/、/a/b/c）直接返回，
 * 相对路径 ./assets/ 会被解析到当前虚拟目录下而加载失败；仅在 404.html 将指向静态资源的
 * ./ 前缀重写为根路径 /，同时保留 index.html 与各工具页的 ./ 以兼容子目录自托管。
 */
export function render404Page(html) {
  return html.replace(/(\b(?:src|href)=")\.\//g, '$1/');
}

export function prerenderDist(distDir) {
  const html = readFileSync(join(distDir, 'index.html'), 'utf-8');
  const messages = Object.fromEntries(LOCALES.map((locale) => [locale, loadMessages(locale)]));
  for (const slug of TOOL_SLUGS) {
    writeFileSync(join(distDir, `${slug}.html`), renderToolPage(html, slug, messages));
  }
  writeFileSync(join(distDir, '404.html'), render404Page(html));
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  prerenderDist(join(root, 'dist'));
  console.log(
    `已生成 ${TOOL_SLUGS.length} 个工具页（${TOOL_SLUGS.map((s) => `${s}.html`).join('、')}）和 404.html`,
  );
}
