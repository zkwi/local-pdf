import { useCallback, useSyncExternalStore } from 'react';
import { HOME, TOOLS } from './tools.ts';
import type { Tool } from './tools.ts';

/**
 * 路径路由，不引入路由库：每个工具一个路径（/word-to-pdf），首页是 PDF 转 Word。
 * 站点根从当前路径与资源基址推出来，托管在子目录下也能用；?lang= 参数在跳转时保留。
 */

export interface ParsedRoute {
  readonly tool: Tool;
  readonly root: string;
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

export function parsePath(pathname: string, baseRoot = '/'): ParsedRoute {
  const fallbackRoot = normalizeRoot(baseRoot);
  const cleaned = pathname.replace(/\/{2,}/g, '/');
  const trimmed = cleaned.replace(/\/+$/, '');
  if (trimmed === '') return { tool: HOME, root: fallbackRoot };

  const slash = trimmed.lastIndexOf('/');
  const segment = trimmed.slice(slash + 1);
  const dir = normalizeRoot(trimmed.slice(0, slash + 1));
  const slug = segment.replace(/\.html$/i, '');

  const tool = TOOLS.find((t) => t.slug !== '' && t.slug === slug);
  if (tool !== undefined) return { tool, root: dir };

  if (segment.toLowerCase() === 'index.html') return { tool: HOME, root: dir };

  if (
    fallbackRoot !== '/' &&
    (cleaned === fallbackRoot.slice(0, -1) || cleaned.startsWith(fallbackRoot))
  ) {
    return { tool: HOME, root: fallbackRoot };
  }

  return { tool: HOME, root: '/' };
}

export function formatToolHref(tool: Tool, pathname: string, search = '', baseRoot = '/'): string {
  const { root } = parsePath(pathname, baseRoot);
  const path = root + tool.slug;
  const lang = new URLSearchParams(search).get('lang');
  if (lang === null) return path;
  const params = new URLSearchParams();
  params.set('lang', lang);
  return `${path}?${params.toString()}`;
}

export function toolPath(tool: Tool): string {
  const { root } = parsePath(location.pathname, detectBaseRoot());
  return root + tool.slug;
}

export function toolHref(tool: Tool): string {
  return formatToolHref(tool, location.pathname, location.search, detectBaseRoot());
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

function snapshot(): Tool {
  return parsePath(location.pathname, detectBaseRoot()).tool;
}

export function useTool(): [Tool, (tool: Tool) => void] {
  const tool = useSyncExternalStore(subscribe, snapshot, () => HOME);
  const navigate = useCallback((next: Tool) => {
    const href = toolHref(next);
    const targetPath = new URL(href, location.href).pathname;
    if (next.id === snapshot().id && location.pathname === targetPath) return;
    history.pushState(null, '', href);
    for (const listener of listeners) listener();
    window.scrollTo({ top: 0 });
  }, []);
  return [tool, navigate];
}
