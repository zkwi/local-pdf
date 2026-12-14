import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import type { ConversionWarning } from '../core/contracts/layout.ts';
import type { Locale } from '../core/contracts/options.ts';
import type {
  ConversionProgress,
  ConversionStage,
  MessageParams,
} from '../core/contracts/report.ts';
import { detectBaseRoot, parsePath, replaceLocalePath } from '../ui/router.ts';
import type { WorkerError } from '../worker/protocol.ts';
import type { MessageKey, Messages } from './messages/zh-CN.ts';

export type { Locale, MessageKey, Messages };

export const LOCALES: readonly { readonly value: Locale; readonly label: string }[] = [
  { value: 'zh-CN', label: '简体中文' },
  { value: 'zh-TW', label: '繁體中文' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
];

const LOCALE_SET = new Set<string>(LOCALES.map((l) => l.value));

const LOADERS: Record<Locale, () => Promise<Messages>> = {
  'zh-CN': () => import('./messages/zh-CN.ts').then((m) => m.zhCN),
  'zh-TW': () => import('./messages/zh-TW.ts').then((m) => m.zhTW),
  en: () => import('./messages/en.ts').then((m) => m.en),
  ja: () => import('./messages/ja.ts').then((m) => m.ja),
};

const cache = new Map<Locale, Messages>();
const inflight = new Map<Locale, Promise<Messages>>();

/** 按需加载单个语言包：首屏只下当前这一份，切语言时再下对应那份 */
export function loadLocale(locale: Locale): Promise<Messages> {
  const cached = cache.get(locale);
  if (cached !== undefined) return Promise.resolve(cached);
  const pending = inflight.get(locale);
  if (pending !== undefined) return pending;
  const promise = LOADERS[locale]()
    .then((messages) => {
      cache.set(locale, messages);
      return messages;
    })
    .finally(() => {
      inflight.delete(locale);
    });
  inflight.set(locale, promise);
  return promise;
}

const STORAGE_KEY = 'local-pdf.locale';
const LANG_PARAM = 'lang';

function isLocale(value: string | null): value is Locale {
  return value !== null && LOCALE_SET.has(value);
}

function localeFromUrl(): Locale | null {
  const value = new URLSearchParams(location.search).get(LANG_PARAM);
  if (isLocale(value)) return value;
  const route = parsePath(location.pathname, detectBaseRoot());
  if (route.locale) return route.locale;
  return isLocale(history.state?.locale) ? history.state.locale : null;
}

function matchLocale(tag: string): Locale | null {
  const lower = tag.toLowerCase();
  if (lower.startsWith('zh')) {
    // zh-TW / zh-HK / zh-MO / zh-Hant-* 走繁体，其余中文走简体
    return /hant|tw|hk|mo/.test(lower) ? 'zh-TW' : 'zh-CN';
  }
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('en')) return 'en';
  return null;
}

/**
 * 浏览器语言一个都对不上时按时区猜地区：在这些时区里用别的界面语言的人，
 * 多半还是读这几种文字。index.html 里的启动脚本有同一份表。
 */
const TIMEZONE_LOCALES: Readonly<Record<string, Locale>> = {
  'Asia/Shanghai': 'zh-CN',
  'Asia/Chongqing': 'zh-CN',
  'Asia/Harbin': 'zh-CN',
  'Asia/Urumqi': 'zh-CN',
  'Asia/Taipei': 'zh-TW',
  'Asia/Hong_Kong': 'zh-TW',
  'Asia/Macau': 'zh-TW',
  'Asia/Tokyo': 'ja',
};

function localeFromTimeZone(): Locale | null {
  try {
    return TIMEZONE_LOCALES[Intl.DateTimeFormat().resolvedOptions().timeZone] ?? null;
  } catch {
    return null;
  }
}

/** 优先级：旧链接参数 → 语言路径或历史记录 → 上次的选择 → 浏览器语言 → 时区 → 英文 */
export function detectLocale(): Locale {
  const fromUrl = localeFromUrl();
  if (fromUrl !== null) return fromUrl;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    /* 隐私模式可能禁用 localStorage */
  }
  for (const tag of navigator.languages ?? [navigator.language]) {
    const hit = matchLocale(tag);
    if (hit !== null) return hit;
  }
  return localeFromTimeZone() ?? 'en';
}

export function interpolate(template: string, params?: MessageParams): string {
  if (params === undefined) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

/** 英文句间用空格拼接，中日文句末已有全角句号，不再插 ASCII 空格 */
export function joinDescription(locale: Locale, lede: string, suffix: string): string {
  return locale === 'en' ? `${lede} ${suffix}` : `${lede}${suffix}`;
}

/** 日文标题中「ブラウザで」后接 ASCII（如 PDF / Word）留半角空格，接假名/汉字则紧接 */
export function formatToolDocTitle(locale: Locale, template: string, toolTitle: string): string {
  const title = locale === 'ja' && /^[A-Za-z0-9]/.test(toolTitle) ? ` ${toolTitle}` : toolTitle;
  return interpolate(template, { tool: title });
}

/** 区分纯扫描 OCR 与自带扫描文字层的版面复核文案 */
export function warningMessageKey(warning: ConversionWarning): MessageKey {
  if (warning.code === 'scan-layout-review' && warning.params?.source === 'ocr') {
    return 'warning.scan-layout-review.ocr';
  }
  return `warning.${warning.code}` as MessageKey;
}

export interface I18n {
  readonly locale: Locale;
  readonly setLocale: (locale: Locale) => void;
  readonly t: (key: MessageKey, params?: MessageParams) => string;
  /** 按数量选 `${key}.one` / `${key}.other`，count 自动进 params */
  readonly tn: (key: string, count: number, params?: MessageParams) => string;
  readonly progressText: (progress: ConversionProgress) => string;
  readonly stageLabel: (stage: ConversionStage) => string;
  readonly warningText: (warning: ConversionWarning) => string;
  readonly errorText: (error: WorkerError) => string;
}

const I18nContext = createContext<I18n | null>(null);

interface I18nProviderProps {
  readonly children: ReactNode;
  readonly initialLocale?: Locale;
  readonly initialMessages?: Messages;
}

function commitLocale(next: Locale): void {
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* ignore */
  }
  replaceLocalePath(next);
}

export function I18nProvider({ children, initialLocale, initialMessages }: I18nProviderProps) {
  const [state, setState] = useState<{
    readonly locale: Locale;
    readonly messages: Messages | null;
  }>(() => {
    const detected = initialLocale ?? detectLocale();
    if (initialMessages !== undefined) cache.set(detected, initialMessages);
    return { locale: detected, messages: initialMessages ?? cache.get(detected) ?? null };
  });
  const requestSeq = useRef(0);

  useEffect(
    () => () => {
      requestSeq.current++;
    },
    [],
  );

  // 未预加载（例如测试中直接挂载）时自动拉取当前语言包
  useEffect(() => {
    if (state.messages !== null) return;
    let alive = true;
    const target = state.locale;
    void loadLocale(target)
      .then((messages) => {
        if (alive)
          setState((prev) => (prev.locale === target ? { locale: target, messages } : prev));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [state.locale, state.messages]);

  const changeLocale = useCallback((next: Locale, remember: boolean) => {
    const req = ++requestSeq.current;
    const apply = (messages: Messages): void => {
      if (requestSeq.current !== req) return;
      if (remember) commitLocale(next);
      setState({ locale: next, messages });
    };
    const cached = cache.get(next);
    if (cached) apply(cached);
    else
      void loadLocale(next)
        .then(apply)
        .catch(() => undefined);
  }, []);
  const setLocale = useCallback((next: Locale) => changeLocale(next, true), [changeLocale]);

  // 前进/后退也要恢复相应语言，不覆盖用户保存的偏好，或给历史再写入一个地址。
  useEffect(() => {
    const onPop = (): void => changeLocale(detectLocale(), false);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [changeLocale]);

  const { locale, messages } = state;
  const value = useMemo<I18n>(() => {
    const t = (key: MessageKey, params?: MessageParams): string =>
      interpolate(messages?.[key] ?? key, params);
    const tn = (key: string, count: number, params?: MessageParams): string =>
      t(`${key}.${count === 1 ? 'one' : 'other'}` as MessageKey, { count, ...params });
    return {
      locale,
      setLocale,
      t,
      tn,
      progressText: (p) => t(`progress.${p.key}` as MessageKey, p.params),
      stageLabel: (stage) => t(`stage.${stage}` as MessageKey),
      warningText: (w) =>
        t(warningMessageKey(w), {
          page: w.pageIndex !== undefined ? w.pageIndex + 1 : '',
          ...w.params,
        }),
      errorText: (e) =>
        e.code === 'unknown' && e.detail === 'read-file'
          ? t('error.read-file')
          : t(`error.${e.code}` as MessageKey, { detail: e.detail ?? '' }),
    };
  }, [locale, messages, setLocale]);

  // 这里只同步 html lang；meta description、og:locale 和 canonical 统一由 App 按当前工具同步。
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (ctx === null) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
