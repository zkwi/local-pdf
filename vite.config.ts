import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

/** OCR 运行时从 CDN 取 wasm 时必须和 SDK 打包进来的 ORT 是同一个版本 */
const ortVersion = (
  JSON.parse(
    readFileSync(new URL('./node_modules/onnxruntime-web/package.json', import.meta.url), 'utf-8'),
  ) as { version: string }
).version;

export default defineConfig({
  // 相对 base，方便直接扔到任意静态目录 / file 协议以外的子路径下托管
  base: './',
  plugins: [react()],
  define: {
    __ORT_VERSION__: JSON.stringify(ortVersion),
    __APP_VERSION__: JSON.stringify(
      (
        JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as {
          version: string;
        }
      ).version,
    ),
  },
  resolve: {
    alias: {
      '@core': fileURLToPath(new URL('./src/core', import.meta.url)),
      // remark 链路里的这个包 browser 入口在模块顶层 document.createElement，Worker 里直接炸；
      // 它的 node 入口是纯 JS 查表，主线程和 Worker 都能用
      'decode-named-character-reference': fileURLToPath(
        new URL('./node_modules/decode-named-character-reference/index.js', import.meta.url),
      ),
      // PaddleOCR.js 按 ADR 006 固定走 worker:true，预打包的 worker-entry-*.js 已自带这两个库；
      // SDK 主入口里的顶层静态导入只在直连模式用到，指向空 stub 消除 ~10.4 MB 重复块与 fs/path/crypto 告警
      '@techstark/opencv-js': fileURLToPath(
        new URL('./src/core/ocr/empty-stub.ts', import.meta.url),
      ),
      'clipper-lib': fileURLToPath(new URL('./src/core/ocr/empty-stub.ts', import.meta.url)),
    },
  },
  worker: {
    format: 'es',
    rollupOptions: {
      // SDK 主模块里 import('onnxruntime-web') 只有直连模式会走到；我们只用 worker 模式。
      // 不排除的话 Rollup 会把 26.5 MiB 的 jsep wasm 当资源复制进 dist，超出 Pages 的单文件上限。
      // 这个 import 发生在转换 Worker 里，所以要写在 worker.rollupOptions 而不是 build.rollupOptions。
      external: ['onnxruntime-web'],
    },
  },
  optimizeDeps: {
    // PaddleOCR.js 内部用 new URL('./assets/worker-entry-*.js', import.meta.url) 起嵌套 Worker，
    // 预构建会把 import.meta.url 指到 .vite/deps 下，相对路径就找不到了，必须排除。
    exclude: ['@paddleocr/paddleocr-js'],
    include: [
      // 这些只在转换 Worker 里用到；提前列出来，避免首次转换途中发现新依赖而触发整页重载
      'pdfjs-dist',
      'pdfjs-dist/build/pdf.worker.mjs',
      'docx',
      'fflate',
      'unified',
      'remark-stringify',
      'remark-gfm',
    ],
  },
  build: {
    target: 'es2022',
    // pdf.js worker 打进转换 worker 里，单块必然偏大，关掉噪音告警
    chunkSizeWarningLimit: 4096,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
