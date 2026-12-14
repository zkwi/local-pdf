import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectBaseRoot, parsePath, replaceLocalePath, toolPath } from '../src/ui/router.ts';
import { HOME, TOOLS, toolById } from '../src/ui/tools.ts';

describe('路径路由 parsePath', () => {
  it('根路径、index.html 和 404.html 都回到首页且 root 为 /', () => {
    for (const path of ['/', '', '//', '/index.html', '/INDEX.HTML', '/404.html']) {
      const parsed = parsePath(path);
      expect(parsed.tool.id, path).toBe(HOME.id);
      expect(parsed.root, path).toBe('/');
    }
  });

  it('每个工具路径支持裸路径、末尾斜杠与可选 .html 后缀', () => {
    for (const tool of TOOLS) {
      if (tool.slug === '') continue;
      for (const path of [
        `/${tool.slug}`,
        `/${tool.slug}/`,
        `/${tool.slug}.html`,
        `/${tool.slug}.HTML`,
      ]) {
        const parsed = parsePath(path);
        expect(parsed.tool.id, path).toBe(tool.id);
        expect(parsed.root, path).toBe('/');
      }
    }
  });

  it('未知路径回退到首页，且不会把未知路径本身拼成 root 前缀', () => {
    for (const path of [
      '/nonexistent-path',
      '/nonexistent-path/',
      '/nonexistent/deep/path',
      '/nonexistent-path.html',
    ]) {
      const parsed = parsePath(path);
      expect(parsed.tool.id, path).toBe(HOME.id);
      expect(parsed.root, path).toBe('/');
    }
  });

  it('保留子目录部署前缀（含裸路径、.html、index.html 和已知 baseRoot）', () => {
    expect(parsePath('/subpath/word-to-pdf')).toEqual({
      tool: toolById('word-to-pdf'),
      root: '/subpath/',
    });
    expect(parsePath('/subpath/word-to-pdf/')).toEqual({
      tool: toolById('word-to-pdf'),
      root: '/subpath/',
    });
    expect(parsePath('/subpath/word-to-pdf.html')).toEqual({
      tool: toolById('word-to-pdf'),
      root: '/subpath/',
    });
    expect(parsePath('/a/b/compress-images.html')).toEqual({
      tool: toolById('compress-images'),
      root: '/a/b/',
    });
    expect(parsePath('/subpath/index.html')).toEqual({
      tool: HOME,
      root: '/subpath/',
    });
    expect(parsePath('/subpath/', '/subpath/')).toEqual({
      tool: HOME,
      root: '/subpath/',
    });
    expect(parsePath('/subpath/nonexistent-path', '/subpath/')).toEqual({
      unknown: true,
      tool: HOME,
      root: '/subpath/',
    });
  });
});

describe('多语言工具路径', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('每个工具和首页的语言路径都能往返，根目录取自资源位置', () => {
    for (const root of ['/', '/subpath/', '/a/b/', '/ja/']) {
      for (const tool of TOOLS) {
        for (const locale of ['en', 'zh-CN', 'zh-TW', 'ja'] as const) {
          const url = toolPath(tool, locale, root);
          const route = parsePath(url, root);
          expect(route.root, url).toBe(root);
          expect(route.locale ?? 'en', url).toBe(locale);
          expect(route.tool, url).toBe(tool);
          expect(route.unknown, url).toBeUndefined();
          const file = url + (tool.slug ? '.html' : 'index.html');
          expect(parsePath(file, root), file).toEqual(route);
        }
      }
    }
    expect(toolPath(HOME, 'en')).toBe('/');
    expect(toolPath(HOME, 'ja')).toBe('/ja/');
    expect(toolPath(toolById('word-to-pdf'), 'zh-CN', '/sub/')).toBe('/sub/zh-CN/word-to-pdf');
  });

  it('旧参数链接统一成静态地址，保留其他参数和片段', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', new URL('https://example.com/word-to-pdf.html?lang=ja&from=a#main'));
    replaceLocalePath('ja');
    expect(String(replaceState.mock.calls[0][2])).toBe(
      'https://example.com/ja/word-to-pdf?from=a#main',
    );
    vi.stubGlobal('location', new URL('https://example.com/zh-TW/?lang=en'));
    replaceLocalePath('en');
    expect(String(replaceState.mock.calls[1][2])).toBe('https://example.com/');
  });

  it('深层未知地址即使以工具名结尾也不会改写地址或污染后续链接', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    for (const path of ['/bad/', '/a/b/word-to-pdf', '/x/index.html', '/ja/no-such-page']) {
      const route = parsePath(path, '/');
      expect(route).toEqual({ tool: HOME, root: '/', unknown: true });
      vi.stubGlobal('location', new URL(path, 'https://example.com'));
      replaceLocalePath('zh-CN');
    }
    expect(replaceState).not.toHaveBeenCalled();
  });
});

describe('detectBaseRoot', () => {
  it('从生产构建与开发态模块 URL 正确推导站点根路径', () => {
    expect(detectBaseRoot('https://localpdfconverter.com/assets/index-abc.js')).toBe('/');
    expect(detectBaseRoot('https://user.github.io/local-pdf/assets/index-abc.js')).toBe(
      '/local-pdf/',
    );
    expect(detectBaseRoot('https://example.com/a/b/assets/index-abc.js')).toBe('/a/b/');
    expect(detectBaseRoot('http://localhost:5173/src/ui/router.ts')).toBe('/');
    expect(detectBaseRoot('http://localhost:5173/sub/src/ui/router.ts')).toBe('/sub/');
    expect(detectBaseRoot('file:///C:/repo/src/ui/router.ts')).toBe('/');
  });
});
