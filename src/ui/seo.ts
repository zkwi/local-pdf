import { formatToolDocTitle, joinDescription } from '../i18n/index.tsx';
import type { I18n, Locale, MessageKey } from '../i18n/index.tsx';
import { SITE } from '../site.ts';
import { toolPath } from './router.ts';
import type { Tool } from './tools.ts';

export const OG_LOCALE: Record<Locale, string> = {
  en: 'en_US',
  'zh-CN': 'zh_CN',
  'zh-TW': 'zh_TW',
  ja: 'ja_JP',
};

export const LANGUAGES = Object.keys(OG_LOCALE) as Locale[];

const HREFLANG: Record<Locale, string> = {
  en: 'en',
  'zh-CN': 'zh-Hans',
  'zh-TW': 'zh-Hant',
  ja: 'ja',
};

export function pageUrl(tool: Tool, locale: Locale): string {
  return SITE.origin + toolPath(tool, locale);
}

/** 英文也是未指定语言时的默认入口，两者共享一个规范地址。 */
export function alternates(tool: Tool) {
  return [
    { lang: 'x-default', url: pageUrl(tool, 'en') },
    ...LANGUAGES.map((locale) => ({ lang: HREFLANG[locale], url: pageUrl(tool, locale) })),
  ];
}

/** 静态 HTML、切换工具后的标签和结构化数据共用。 */
export function pageMeta(tool: Tool, locale: Locale, t: I18n['t']) {
  const heading = t(`tool.${tool.id}.title` as MessageKey);
  const lede = t(`tool.${tool.id}.lede` as MessageKey);
  const title =
    tool.id === 'pdf-to-word'
      ? t('app.docTitle')
      : tool.id === 'pdf-to-markdown' || tool.id === 'pdf-to-images'
        ? t(`tool.${tool.id}.docTitle`)
        : formatToolDocTitle(locale, t('tool.docTitle'), heading);
  const description =
    tool.slug === '' ? t('meta.description') : joinDescription(locale, lede, t('meta.suffix'));
  return { title, description, heading, lede, url: pageUrl(tool, locale) };
}
