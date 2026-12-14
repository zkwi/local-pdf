import { useCallback, useSyncExternalStore } from 'react';
import type { Locale } from '../core/contracts/options.ts';
import { HOME, TOOLS } from './tools.ts';
import type { Tool } from './tools.ts';

/**
 * 路径路由，不引入路由库：每个工具一个路径（/word-to-pdf），首页是 PDF 转 Word。
 * 英文沿用原来的地址，其他语言各有一个目录。站点根从资源基址推导，兼容子目录部署。
 */

export interface ParsedRoute {
  readonly tool: Tool;
  readonly root: string;
  readonly locale?: Locale;
  readonly unknown?: boolean;
}

function normalizeRoot(root: string): string {
  const collapsed = root.replace(/\/{2,}/g, '/');
  if (collapsed === '' || collapsed === '/') return '/';
  const withLeading = collapsed.startsWith('/') ? collapsed : `/${collapsed}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

/**
 * 从当前模块 URL 推导站点基址：生产构建块位于 <root>assets/*.js，开发态位于 <root>src/...。
 * 用于区分「子目录部署的首页（/subpath/）」与「根部署下的未知路径（/nonexistent-path）」。
 */
export function detectBaseRoot(moduleUrl: string = import.meta.url): string {
  try {
    const url = new URL(moduleUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '/';
    const path = url.pathname.replace(/\/{2,}/g, '/');
    const assetsIdx = path.lastIndexOf('/assets/');
    if (assetsIdx >= 0) return normalizeRoot(path.slice(0, assetsIdx + 1));
    const srcIdx = path.lastIndexOf('/src/');
    if (srcIdx >= 0) return normalizeRoot(path.slice(0, srcIdx + 1));
  } catch {
    /* ignore */
  }
  return '/';
}

/** 正式运行时传入模块所在根目录，避免 /bad/word-to-pdf 把未知目录带进所有导航链接。 */
export function parsePath(pathname: string, baseRoot?: string): ParsedRoute {
  const root = normalizeRoot(baseRoot ?? '/');
  const clean = pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  if (!clean || clean === root.slice(0, -1)) return { tool: HOME, root };

  const parts = clean.split('/');
  const last = parts.at(-1)!.replace(/\.html$/i, '');
  const tool = TOOLS.find((t) => t.slug === last);
  const index = /\/index\.html$/i.test(clean);
  if (tool || index) parts.pop();

  const prefix =
    baseRoot !== undefined && normalizeRoot(parts.join('/')) === root ? undefined : parts.at(-1);
  const locale = prefix === 'zh-CN' || prefix === 'zh-TW' || prefix === 'ja' ? prefix : undefined;
  if (locale) parts.pop();
  const dir = normalizeRoot(parts.join('/'));
  const known = tool || index || locale;
  if (!known || (baseRoot !== undefined && dir !== root)) {
    return { tool: HOME, root, unknown: true };
  }
  return { tool: tool ?? HOME, root: dir, ...(locale ? { locale } : {}) };
}

export function toolPath(tool: Tool, locale: Locale, root = '/'): string {
  return root + (locale === 'en' ? '' : locale + '/') + tool.slug;
}

/** 旧版 ?lang= 链接也能打开。只规范化已知页面，保留其他查询参数、锚点及自托管前缀。 */
export function replaceLocalePath(locale: Locale): void {
  const url = new URL(location.href);
  const route = parsePath(url.pathname, detectBaseRoot());
  if (route.unknown) return;
  url.pathname = toolPath(route.tool, locale, route.root);
  url.searchParams.delete('lang');
  history.replaceState({ ...history.state, locale }, '', url);
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

function snapshot(): Tool | null {
  const route = parsePath(location.pathname, detectBaseRoot());
  return route.unknown ? null : route.tool;
}

export function useTool(locale: Locale): [Tool, (tool: Tool) => void, boolean] {
  const tool = useSyncExternalStore(subscribe, snapshot, () => HOME);
  const navigate = useCallback(
    (next: Tool) => {
      const href = toolPath(next, locale, detectBaseRoot());
      const targetPath = new URL(href, location.href).pathname;
      if (next.id === snapshot()?.id && location.pathname === targetPath) return;
      history.pushState({ locale }, '', href);
      for (const listener of listeners) listener();
      window.scrollTo({ top: 0 });
    },
    [locale],
  );
  return [tool ?? HOME, navigate, tool === null];
}
