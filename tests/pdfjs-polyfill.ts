import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// pdf.js 6 用了 Promise.try 和 Uint8Array.prototype.toHex/fromHex/toBase64（ES2025），Node 22 还没有
const P = Promise as unknown as {
  try?: (fn: (...a: unknown[]) => unknown, ...args: unknown[]) => Promise<unknown>;
};
if (typeof P.try !== 'function')
  P.try = (fn, ...args) => new Promise((resolve) => resolve(fn(...args)));
const U = Uint8Array.prototype as unknown as Record<string, unknown>;
if (typeof U.toHex !== 'function') {
  U.toHex = function (this: Uint8Array) {
    return Array.from(this, (b) => b.toString(16).padStart(2, '0')).join('');
  };
}
if (typeof U.toBase64 !== 'function') {
  U.toBase64 = function (this: Uint8Array) {
    return Buffer.from(this).toString('base64');
  };
}
const UC = Uint8Array as unknown as Record<string, unknown>;
if (typeof UC.fromHex !== 'function') {
  UC.fromHex = (hex: string) => new Uint8Array(Buffer.from(hex, 'hex'));
}
if (typeof UC.fromBase64 !== 'function') {
  UC.fromBase64 = (b64: string) => new Uint8Array(Buffer.from(b64, 'base64'));
}
// pdf.js 6 还用了 Map/WeakMap 的 getOrInsertComputed / getOrInsert（ES2026 提案），Node 22 同样没有
for (const proto of [Map.prototype, WeakMap.prototype] as unknown as Record<string, unknown>[]) {
  if (typeof proto.getOrInsertComputed !== 'function') {
    proto.getOrInsertComputed = function (
      this: Map<unknown, unknown>,
      key: unknown,
      cb: (k: unknown) => unknown,
    ) {
      if (!this.has(key)) this.set(key, cb(key));
      return this.get(key);
    };
  }
  if (typeof proto.getOrInsert !== 'function') {
    proto.getOrInsert = function (this: Map<unknown, unknown>, key: unknown, value: unknown) {
      if (!this.has(key)) this.set(key, value);
      return this.get(key);
    };
  }
}

// pdf.js 6 字体解析用了 Math.sumPrecise（ES2026），Node 22 还没有
const M = Math as unknown as { sumPrecise?: (items: Iterable<number>) => number };
if (typeof M.sumPrecise !== 'function') {
  M.sumPrecise = (items: Iterable<number>): number => {
    let sum = -0;
    let comp = 0;
    let posInf = false;
    let negInf = false;
    let nan = false;
    for (const value of items) {
      if (typeof value !== 'number') throw new TypeError('Math.sumPrecise requires numbers');
      if (Number.isNaN(value)) {
        nan = true;
      } else if (value === Infinity) {
        posInf = true;
      } else if (value === -Infinity) {
        negInf = true;
      } else if (!nan && !posInf && !negInf) {
        if (Object.is(sum, -0) && Object.is(value, -0)) continue;
        const t = sum + value;
        comp += Math.abs(sum) >= Math.abs(value) ? sum - t + value : value - t + sum;
        sum = t;
      }
    }
    if (nan || (posInf && negInf)) return NaN;
    if (posInf) return Infinity;
    if (negInf) return -Infinity;
    return sum + comp;
  };
}

// Node 测试里 PdfSession.open 走 useWorkerFetch:true + assetBase='http://localhost/'：
// 仅对本地已存在的 pdf.js 静态资产（cmaps / standard_fonts / wasm / iccs）从磁盘响应，
// 其他 URL 原样放行，避免把无本地 HTTP 服务导致的 fetch failed / XMLHttpRequest 缺口变成噪音。
const PDFJS_ORIGIN = 'http://localhost';
const PDFJS_PATH_PREFIX = '/pdfjs/';
const PDFJS_ASSET_DIRS = new Set(['cmaps', 'standard_fonts', 'wasm', 'iccs']);
const PUBLIC_PDFJS_ROOT = fileURLToPath(new URL('../public/pdfjs/', import.meta.url));
const DIST_PDFJS_ROOT = fileURLToPath(new URL('../node_modules/pdfjs-dist/', import.meta.url));

type LocalAssetMatch =
  { readonly exists: true; readonly filePath: string } | { readonly exists: false };

function matchLocalPdfjsAsset(rawUrl: string): LocalAssetMatch | null {
  if (!rawUrl.startsWith(`${PDFJS_ORIGIN}${PDFJS_PATH_PREFIX}`)) return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.origin !== PDFJS_ORIGIN || !parsed.pathname.startsWith(PDFJS_PATH_PREFIX)) {
    return null;
  }
  const relative = decodeURIComponent(parsed.pathname.slice(PDFJS_PATH_PREFIX.length));
  const slash = relative.indexOf('/');
  if (slash <= 0) return null;
  const dir = relative.slice(0, slash);
  if (!PDFJS_ASSET_DIRS.has(dir)) return null;
  for (const root of [PUBLIC_PDFJS_ROOT, DIST_PDFJS_ROOT]) {
    const baseDir = path.resolve(root, dir);
    const target = path.resolve(root, relative);
    if (target.startsWith(`${baseDir}${path.sep}`) && existsSync(target)) {
      return { exists: true, filePath: target };
    }
  }
  return { exists: false };
}

const FETCH_PATCHED = Symbol.for('local-pdf.pdfjs-local-fetch');
const globalRecord = globalThis as unknown as Record<PropertyKey, unknown>;
if (typeof globalThis.fetch === 'function' && globalRecord[FETCH_PATCHED] !== true) {
  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const match = matchLocalPdfjsAsset(url);
    if (match === null) return originalFetch(input, init);
    if (!match.exists) return new Response(null, { status: 404, statusText: 'Not Found' });
    const bytes = await readFile(match.filePath);
    return new Response(bytes, { status: 200 });
  };
  globalRecord[FETCH_PATCHED] = true;
}

if (typeof globalThis.XMLHttpRequest === 'undefined') {
  class LocalPdfjsXMLHttpRequest {
    static readonly UNSENT = 0;
    static readonly OPENED = 1;
    static readonly HEADERS_RECEIVED = 2;
    static readonly LOADING = 3;
    static readonly DONE = 4;

    readyState = 0;
    status = 0;
    statusText = '';
    responseType = '';
    response: unknown = null;
    responseText = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onreadystatechange: (() => void) | null = null;

    #method = '';
    #url = '';

    open(method: string, url: string | URL): void {
      this.#method = method.toUpperCase();
      this.#url = typeof url === 'string' ? url : url.href;
      this.readyState = LocalPdfjsXMLHttpRequest.OPENED;
    }

    send(): void {
      const match = this.#method === 'GET' ? matchLocalPdfjsAsset(this.#url) : null;
      if (match === null) {
        throw new Error(
          `Unsupported XMLHttpRequest in Node test polyfill: ${this.#method} ${this.#url}`,
        );
      }
      if (!match.exists) {
        this.status = 404;
        this.statusText = 'Not Found';
        this.readyState = LocalPdfjsXMLHttpRequest.DONE;
        this.onreadystatechange?.();
        return;
      }
      const bytes = readFileSync(match.filePath);
      if (this.responseType === 'arraybuffer') {
        this.response = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      } else {
        this.responseText = bytes.toString('utf-8');
        this.response = this.responseText;
      }
      this.status = 200;
      this.statusText = 'OK';
      this.readyState = LocalPdfjsXMLHttpRequest.DONE;
      this.onreadystatechange?.();
      this.onload?.();
    }
  }
  globalRecord.XMLHttpRequest = LocalPdfjsXMLHttpRequest;
}
