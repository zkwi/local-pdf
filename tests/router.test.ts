import { describe, expect, it } from 'vitest';
import { detectBaseRoot, formatToolHref, parsePath } from '../src/ui/router.ts';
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
      tool: HOME,
      root: '/subpath/',
    });
  });
});

describe('formatToolHref 与 ?lang= 参数', () => {
  it('未知路径和 .html 路径生成的导航链接不被污染，且保留 ?lang= 参数', () => {
    const md = toolById('pdf-to-markdown');
    const word = toolById('word-to-pdf');

    expect(formatToolHref(md, '/nonexistent-path')).toBe('/pdf-to-markdown');
    expect(formatToolHref(md, '/nonexistent-path', '?lang=zh-CN')).toBe(
      '/pdf-to-markdown?lang=zh-CN',
    );
    expect(formatToolHref(HOME, '/nonexistent-path', '?lang=zh-CN&extra=1')).toBe('/?lang=zh-CN');

    expect(formatToolHref(md, '/word-to-pdf.html', '?lang=zh-CN')).toBe(
      '/pdf-to-markdown?lang=zh-CN',
    );
    expect(formatToolHref(HOME, '/word-to-pdf.html', '?lang=zh-CN')).toBe('/?lang=zh-CN');
    expect(formatToolHref(word, '/word-to-pdf.html', '?lang=ja')).toBe('/word-to-pdf?lang=ja');
  });

  it('子目录部署下保留子目录前缀与 ?lang= 参数', () => {
    const md = toolById('pdf-to-markdown');
    expect(formatToolHref(md, '/subpath/word-to-pdf', '?lang=en')).toBe(
      '/subpath/pdf-to-markdown?lang=en',
    );
    expect(formatToolHref(md, '/subpath/word-to-pdf.html', '?lang=zh-TW')).toBe(
      '/subpath/pdf-to-markdown?lang=zh-TW',
    );
    expect(formatToolHref(HOME, '/subpath/word-to-pdf')).toBe('/subpath/');
    expect(formatToolHref(md, '/subpath/', '?lang=ja', '/subpath/')).toBe(
      '/subpath/pdf-to-markdown?lang=ja',
    );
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
