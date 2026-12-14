import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../src/i18n/messages/en.ts';
import type { I18n, Messages } from '../src/i18n/index.tsx';

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (reason?: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const hooks = vi.hoisted(() => {
  let states: unknown[] = [];
  let refs: { current: unknown }[] = [];
  let memos: { value: unknown; deps?: unknown[] }[] = [];
  let effects: { fn: () => void | (() => void); deps?: unknown[]; cleanup?: () => void }[] = [];
  let si = 0;
  let ri = 0;
  let mi = 0;
  let ei = 0;
  let renderFn: (() => unknown) | null = null;
  let latest: unknown;

  const depsChanged = (a?: unknown[], b?: unknown[]): boolean =>
    a === undefined ||
    b === undefined ||
    a.length !== b.length ||
    a.some((v, i) => !Object.is(v, b[i]));

  const runPendingEffects = (): void => {
    for (const e of effects) {
      if (e.cleanup === undefined) {
        const c = e.fn();
        e.cleanup = typeof c === 'function' ? c : () => undefined;
      }
    }
  };

  const rerender = (): void => {
    if (renderFn === null) return;
    si = 0;
    ri = 0;
    mi = 0;
    ei = 0;
    latest = renderFn();
    runPendingEffects();
  };

  return {
    mount<T>(fn: () => T): { current: () => T; unmount: () => void } {
      states = [];
      refs = [];
      memos = [];
      effects = [];
      renderFn = fn;
      rerender();
      return {
        current: () => latest as T,
        unmount: () => {
          for (const e of effects) e.cleanup?.();
          renderFn = null;
        },
      };
    },
    createContext<T>(defaultValue: T) {
      return { Provider: Symbol('Provider'), _defaultValue: defaultValue };
    },
    useContext() {
      return null;
    },
    useState<T>(init: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
      const idx = si++;
      if (!(idx in states)) {
        states[idx] = typeof init === 'function' ? (init as () => T)() : init;
      }
      const setState = (next: T | ((prev: T) => T)): void => {
        states[idx] =
          typeof next === 'function' ? (next as (prev: T) => T)(states[idx] as T) : next;
        rerender();
      };
      return [states[idx] as T, setState];
    },
    useRef<T>(init: T): { current: T } {
      const idx = ri++;
      if (!(idx in refs)) refs[idx] = { current: init };
      return refs[idx] as { current: T };
    },
    useCallback<T extends (...args: never[]) => unknown>(fn: T): T {
      return fn;
    },
    useMemo<T>(fn: () => T, deps?: unknown[]): T {
      const idx = mi++;
      const prev = memos[idx];
      if (prev === undefined || depsChanged(prev.deps, deps)) {
        memos[idx] = { value: fn(), deps };
      }
      return memos[idx].value as T;
    },
    useEffect(fn: () => void | (() => void), deps?: unknown[]): void {
      const idx = ei++;
      const prev = effects[idx];
      if (prev === undefined) {
        effects[idx] = { fn, deps };
      } else if (depsChanged(prev.deps, deps)) {
        prev.cleanup?.();
        effects[idx] = { fn, deps };
      }
    },
  };
});

const loaderControl = vi.hoisted(() => ({
  jaOffline: true,
  zhTwDeferred: null as Deferred<{ zhTW: Messages }> | null,
  zhCnDeferred: null as Deferred<{ zhCN: Messages }> | null,
}));

vi.mock('react', () => ({
  createContext: hooks.createContext,
  useCallback: hooks.useCallback,
  useContext: hooks.useContext,
  useEffect: hooks.useEffect,
  useMemo: hooks.useMemo,
  useRef: hooks.useRef,
  useState: hooks.useState,
}));

vi.mock('../src/i18n/messages/ja.ts', () => {
  if (loaderControl.jaOffline) {
    throw new Error('Failed to fetch dynamically imported module: ja.ts');
  }
  return { ja: {} };
});

vi.mock('../src/i18n/messages/zh-TW.ts', async () => {
  if (loaderControl.zhTwDeferred !== null) {
    return loaderControl.zhTwDeferred.promise;
  }
  return vi.importActual('../src/i18n/messages/zh-TW.ts');
});

vi.mock('../src/i18n/messages/zh-CN.ts', async () => {
  if (loaderControl.zhCnDeferred !== null) {
    return loaderControl.zhCnDeferred.promise;
  }
  return vi.importActual('../src/i18n/messages/zh-CN.ts');
});

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 15));

describe('I18nProvider.setLocale 离线容错与提交时机', () => {
  const storage = new Map<string, string>();
  const setItemSpy = vi.fn((k: string, v: string) => {
    storage.set(k, v);
  });
  const replaceStateSpy = vi.fn((_data: unknown, _unused: string, url?: string | URL | null) => {
    if (url !== undefined && url !== null) {
      currentLocation.href = String(url);
    }
  });
  const currentLocation = new URL('https://localpdfconverter.com/?lang=en');
  const fakeDocument = { documentElement: { lang: 'en' } };
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };

  beforeEach(() => {
    vi.resetModules();
    storage.clear();
    setItemSpy.mockClear();
    replaceStateSpy.mockClear();
    unhandled.length = 0;
    loaderControl.jaOffline = true;
    loaderControl.zhTwDeferred = null;
    loaderControl.zhCnDeferred = null;
    currentLocation.href = 'https://localpdfconverter.com/?lang=en';
    fakeDocument.documentElement.lang = 'en';

    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: setItemSpy,
    });
    vi.stubGlobal('location', currentLocation);
    vi.stubGlobal('history', { replaceState: replaceStateSpy });
    vi.stubGlobal('document', fakeDocument);
    process.on('unhandledRejection', onUnhandled);
  });

  afterEach(() => {
    process.off('unhandledRejection', onUnhandled);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const mountProvider = async () => {
    const { I18nProvider } = await import('../src/i18n/index.tsx');
    const mounted = hooks.mount(() => {
      const element = I18nProvider({
        initialLocale: 'en',
        initialMessages: en,
        children: null,
      }) as { props: { value: I18n } };
      return element.props.value;
    });
    return mounted;
  };

  it('前进后退恢复路径语言及英文历史项，不改写偏好或历史', async () => {
    const { current, unmount } = await mountProvider();
    try {
      storage.set('local-pdf.locale', 'ja');
      currentLocation.href = 'https://localpdfconverter.com/zh-CN/resize-images';
      window.dispatchEvent(new Event('popstate'));
      await vi.waitFor(() => expect(current().locale).toBe('zh-CN'));
      currentLocation.href = 'https://localpdfconverter.com/word-to-pdf';
      vi.stubGlobal('history', { state: { locale: 'en' }, replaceState: replaceStateSpy });
      window.dispatchEvent(new Event('popstate'));
      expect(current().locale).toBe('en');
      expect(setItemSpy).not.toHaveBeenCalled();
      expect(replaceStateSpy).not.toHaveBeenCalled();
    } finally {
      unmount();
    }
  });

  it('离线切换未缓存语言失败时不产生未处理 Promise 拒绝，也不提前改写 localStorage 与 URL', async () => {
    const { current, unmount } = await mountProvider();
    try {
      expect(current().locale).toBe('en');
      current().setLocale('ja');
      await flush();

      expect(unhandled).toEqual([]);
      expect(setItemSpy).not.toHaveBeenCalled();
      expect(replaceStateSpy).not.toHaveBeenCalled();
      expect(currentLocation.href).toBe('https://localpdfconverter.com/?lang=en');
      expect(current().locale).toBe('en');
    } finally {
      unmount();
    }
  });

  it('语言包加载成功后才写入 localStorage 与 URL；并发竞态中被覆盖的旧请求不回写状态', async () => {
    const slowTw = deferred<{ zhTW: Messages }>();
    loaderControl.zhTwDeferred = slowTw;

    const { current, unmount } = await mountProvider();
    try {
      // 1) 未缓存语言 zh-TW 尚未加载完成前，不得提前写 localStorage / URL
      current().setLocale('zh-TW');
      expect(setItemSpy).not.toHaveBeenCalled();
      expect(replaceStateSpy).not.toHaveBeenCalled();

      // 2) 在 zh-TW 尚未返回时切回已缓存语言 en：同步提交
      current().setLocale('en');
      expect(setItemSpy).toHaveBeenCalledTimes(1);
      expect(setItemSpy).toHaveBeenLastCalledWith('local-pdf.locale', 'en');
      expect(replaceStateSpy).toHaveBeenCalledTimes(1);
      expect(currentLocation.href).toBe('https://localpdfconverter.com/');

      // 3) 迟到的 zh-TW 返回后因 requestSeq 过期被忽略，不得覆盖为 zh-TW
      slowTw.resolve({ zhTW: en });
      await flush();
      expect(current().locale).toBe('en');
      expect(setItemSpy).toHaveBeenCalledTimes(1);
      expect(replaceStateSpy).toHaveBeenCalledTimes(1);

      // 4) 再次正常切换未缓存语言 zh-CN：加载完成后才写入 localStorage 与 URL
      const slowCn = deferred<{ zhCN: Messages }>();
      loaderControl.zhCnDeferred = slowCn;
      current().setLocale('zh-CN');
      expect(setItemSpy).toHaveBeenCalledTimes(1);
      expect(replaceStateSpy).toHaveBeenCalledTimes(1);
      slowCn.resolve({ zhCN: en });
      await vi.waitFor(() => {
        expect(current().locale).toBe('zh-CN');
      });

      expect(setItemSpy).toHaveBeenCalledTimes(2);
      expect(setItemSpy).toHaveBeenLastCalledWith('local-pdf.locale', 'zh-CN');
      expect(replaceStateSpy).toHaveBeenCalledTimes(2);
      expect(currentLocation.href).toBe('https://localpdfconverter.com/zh-CN/');
      expect(unhandled).toEqual([]);
    } finally {
      unmount();
    }
  });
});
