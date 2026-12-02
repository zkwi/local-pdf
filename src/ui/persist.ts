import { useCallback, useRef, useSyncExternalStore } from 'react';
import type { Dispatch, SetStateAction } from 'react';

interface StoredOptions<T> {
  /** 这些键不写进存储，读出来时永远用默认值（比如由页面决定的输出格式） */
  readonly omit?: readonly (keyof T)[];
  /** 合并完默认值之后再校验一遍，把过期的枚举值纠正回默认 */
  readonly fix?: (value: T) => T;
}

/** 隐私模式或存储满时退回内存存储，保证同会话内多组件仍能同步 */
const memoryStore = new Map<string, string>();
const listeners = new Map<string, Set<() => void>>();
let storageBound = false;

function notify(key: string): void {
  const set = listeners.get(key);
  if (set === undefined) return;
  for (const listener of set) listener();
}

function onStorage(event: StorageEvent): void {
  if (event.key === null) {
    memoryStore.clear();
    for (const set of listeners.values()) {
      for (const listener of set) listener();
    }
    return;
  }
  memoryStore.delete(event.key);
  notify(event.key);
}

function subscribeKey(key: string, listener: () => void): () => void {
  let set = listeners.get(key);
  if (set === undefined) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(listener);
  if (!storageBound && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
    storageBound = true;
  }
  return () => {
    const current = listeners.get(key);
    current?.delete(listener);
    if (current !== undefined && current.size === 0) listeners.delete(key);
    if (storageBound && listeners.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
      storageBound = false;
    }
  };
}

function readRaw(key: string): string | null {
  if (memoryStore.has(key)) return memoryStore.get(key) ?? null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key: string, raw: string): void {
  try {
    localStorage.setItem(key, raw);
    memoryStore.delete(key);
  } catch {
    /* 隐私模式或存满了：设置只在本次会话里生效 */
    memoryStore.set(key, raw);
  }
  notify(key);
}

function parseStored<T extends object>(
  raw: string | null,
  defaults: T,
  { omit = [], fix }: StoredOptions<T> = {},
): T {
  let stored: unknown = null;
  if (raw !== null) {
    try {
      stored = JSON.parse(raw);
    } catch {
      stored = null;
    }
  }
  const merged = { ...defaults };
  if (stored !== null && typeof stored === 'object') {
    const record = stored as Record<string, unknown>;
    for (const name of Object.keys(defaults) as (keyof T & string)[]) {
      if (omit.includes(name)) continue;
      const value = record[name];
      if (value !== undefined && typeof value === typeof defaults[name]) {
        (merged as Record<string, unknown>)[name] = value;
      }
    }
  }
  return fix === undefined ? merged : fix(merged);
}

/**
 * 读 localStorage 里的设置：只认默认值里有、类型也一致的键，其余一律用默认值，
 * 这样新增字段、改字段类型都不会被旧数据绊倒。
 */
export function loadStored<T extends object>(
  key: string,
  defaults: T,
  options: StoredOptions<T> = {},
): T {
  return parseStored(readRaw(key), defaults, options);
}

export function saveStored<T extends object>(
  key: string,
  value: T,
  omit: readonly (keyof T)[] = [],
): void {
  const copy: Partial<T> = { ...value };
  for (const name of omit) delete copy[name];
  writeRaw(key, JSON.stringify(copy));
}

/**
 * 和 useState 一样用，只是初值从 localStorage 来、改了自动写回去；
 * 同一个 key 在多个已挂载工具间通过 useSyncExternalStore 实时同步，避免互相覆盖。
 */
export function useStored<T extends object>(
  key: string,
  defaults: T,
  options: StoredOptions<T> = {},
): [T, Dispatch<SetStateAction<T>>] {
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const subscribe = useCallback((listener: () => void) => subscribeKey(key, listener), [key]);
  const getSnapshot = useCallback(() => readRaw(key), [key]);
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => null);

  const cacheRef = useRef<{
    readonly key: string;
    readonly raw: string | null;
    readonly value: T;
  } | null>(null);
  if (cacheRef.current === null || cacheRef.current.key !== key || cacheRef.current.raw !== raw) {
    cacheRef.current = { key, raw, value: parseStored(raw, defaults, options) };
  }

  const setValue = useCallback<Dispatch<SetStateAction<T>>>(
    (next) => {
      const current = parseStored(readRaw(key), defaultsRef.current, optionsRef.current);
      const resolved = typeof next === 'function' ? (next as (prev: T) => T)(current) : next;
      saveStored(key, resolved, optionsRef.current.omit);
    },
    [key],
  );

  return [cacheRef.current.value, setValue];
}
