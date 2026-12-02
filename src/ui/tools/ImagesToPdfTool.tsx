import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import type { ImagesToPdfOptions, Rotation } from '../../core/pdfgen/images-to-pdf.ts';
import type { ImagePageSize, PageMargin, PageOrientation } from '../../core/pdfgen/page-layout.ts';
import type { ImageQuality } from '../../core/pdfgen/raster.ts';
import { safeBaseName } from '../../core/util/filename.ts';
import { useI18n } from '../../i18n/index.tsx';
import type { MessageKey } from '../../i18n/index.tsx';
import { DropZone } from '../DropZone.tsx';
import { formatSize } from '../format.ts';
import { Segmented } from '../OptionsPanel.tsx';
import { PanelMore } from '../PanelMore.tsx';
import { useStored } from '../persist.ts';
import { useFileSink, useShell } from '../shell.tsx';
import { isImageFile } from '../tools.ts';
import type { Tool, ToolActivity } from '../tools.ts';

interface Item {
  readonly id: string;
  readonly file: File;
  readonly url: string;
  readonly rotation: Rotation;
  readonly width?: number;
  readonly height?: number;
}

interface Result {
  readonly url: string;
  readonly fileName: string;
  readonly size: number;
  readonly pages: number;
}

type Options = Omit<ImagesToPdfOptions, 'title'>;

const DEFAULT: Options = { pageSize: 'fit', orientation: 'auto', margin: 'none', quality: 'auto' };
const PAGE_SIZES: readonly ImagePageSize[] = ['fit', 'a4', 'letter'];
const ORIENTATIONS: readonly PageOrientation[] = ['auto', 'portrait', 'landscape'];
const MARGINS: readonly PageMargin[] = ['none', 'small', 'normal'];
const QUALITIES: readonly ImageQuality[] = ['auto', 'lossless', 'compact'];

const oneOf = <T extends string>(list: readonly T[], value: T, fallback: T): T =>
  list.includes(value) ? value : fallback;

/** 记住的设置里有过期的枚举值就退回默认 */
function fixOptions(o: Options): Options {
  return {
    pageSize: oneOf(PAGE_SIZES, o.pageSize, DEFAULT.pageSize),
    orientation: oneOf(ORIENTATIONS, o.orientation, DEFAULT.orientation),
    margin: oneOf(MARGINS, o.margin, DEFAULT.margin),
    quality: oneOf(QUALITIES, o.quality, DEFAULT.quality),
  };
}

const STORED_OPTS = { fix: fixOptions };

let seq = 0;

interface ImagesToPdfToolProps {
  readonly tool: Tool;
  readonly active: boolean;
  readonly onActivity: (activity: ToolActivity) => void;
}

/**
 * 图片转 PDF 的合成器：缩略图按添加顺序排开，拖动调顺序、单张旋转，
 * 纸张和质量设置常驻在下面（改过的会记住），点一下生成。
 */
export const ImagesToPdfTool = memo(function ImagesToPdfTool({
  tool,
  active,
  onActivity,
}: ImagesToPdfToolProps) {
  const { t, tn } = useI18n();
  const { toast } = useShell();
  const [items, setItems] = useState<Item[]>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const [options, setOptions] = useStored<Options>('local-pdf.images', DEFAULT, STORED_OPTS);
  // 页边距或图片质量改过的话，打开页面时直接展开，免得设置藏着
  const [moreOpen, setMoreOpen] = useState(
    () => options.margin !== DEFAULT.margin || options.quality !== DEFAULT.quality,
  );
  const [fileName, setFileName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const resultRef = useRef(result);
  resultRef.current = result;
  const [error, setError] = useState<string | null>(null);
  /** 读不出来的那张图：缩略图标红，方便找到后移除 */
  const [failedId, setFailedId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<{ id: string; side: 'before' | 'after' } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  /** 键盘移动缩略图后把焦点留在同一张卡上，到首位/末位按钮变禁用时不掉回 body */
  const focusAfterMove = useRef<{ readonly id: string; readonly dir: 'left' | 'right' } | null>(
    null,
  );

  /** 结果只对生成时的图片和设置有效，动过就作废并中止正在跑的过期生成 */
  const invalidate = useCallback(() => {
    controller.current?.abort();
    if (resultRef.current !== null) {
      URL.revokeObjectURL(resultRef.current.url);
      resultRef.current = null;
    }
    setResult(null);
    setError(null);
    setFailedId(null);
  }, []);

  const addFiles = useCallback(
    (files: readonly File[]): boolean => {
      const images = files.filter(isImageFile);
      const rejected = files.length - images.length;
      if (rejected > 0) toast(tn('drop.unsupported', rejected));
      if (images.length > 0) {
        invalidate();
        const created: Item[] = images.map((file) => ({
          id: `img-${seq++}`,
          file,
          url: URL.createObjectURL(file),
          rotation: 0 as Rotation,
        }));
        setItems((prev) => [...prev, ...created]);
        if (!nameTouched)
          setFileName((name) => (name === '' ? safeBaseName(images[0].name) : name));
      }
      return files.length > 0;
    },
    [invalidate, nameTouched, tn, toast],
  );
  useFileSink(active, addFiles);

  const update = useCallback(
    (fn: (prev: Item[]) => Item[]) => {
      invalidate();
      setItems(fn);
    },
    [invalidate],
  );
  const setOption = <K extends keyof Options>(key: K, value: Options[K]): void => {
    invalidate();
    setOptions((o) => ({ ...o, [key]: value }));
  };

  const remove = (id: string): void => {
    const target = itemsRef.current.find((i) => i.id === id);
    if (target !== undefined) URL.revokeObjectURL(target.url);
    update((prev) => prev.filter((i) => i.id !== id));
  };
  const rotate = (id: string): void =>
    update((prev) =>
      prev.map((i) =>
        i.id === id ? { ...i, rotation: ((i.rotation + 90) % 360) as Rotation } : i,
      ),
    );
  const move = (id: string, delta: number): void => {
    focusAfterMove.current = { id, dir: delta < 0 ? 'left' : 'right' };
    update((prev) => {
      const from = prev.findIndex((i) => i.id === id);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };
  const clear = (): void => {
    for (const i of itemsRef.current) URL.revokeObjectURL(i.url);
    setFileName('');
    setNameTouched(false);
    update(() => []);
  };
  const sortByName = (): void =>
    update((prev) =>
      [...prev].sort((a, b) =>
        a.file.name.localeCompare(b.file.name, undefined, { numeric: true, sensitivity: 'base' }),
      ),
    );
  const reverse = (): void => update((prev) => [...prev].reverse());

  const reorder = (draggedId: string, targetId: string, side: 'before' | 'after'): void =>
    update((prev) => {
      if (draggedId === targetId) return prev;
      const without = prev.filter((i) => i.id !== draggedId);
      const dragged = prev.find((i) => i.id === draggedId);
      if (dragged === undefined) return prev;
      const index = without.findIndex((i) => i.id === targetId);
      if (index < 0) return prev;
      without.splice(side === 'before' ? index : index + 1, 0, dragged);
      return without;
    });

  useEffect(() => {
    const pending = focusAfterMove.current;
    if (pending === null) return;
    focusAfterMove.current = null;
    const card = listRef.current?.querySelector<HTMLLIElement>(`[data-thumb-id="${pending.id}"]`);
    if (card === null || card === undefined) return;
    const preferred = card.querySelector<HTMLButtonElement>(`[data-move="${pending.dir}"]`);
    const opposite = card.querySelector<HTMLButtonElement>(
      `[data-move="${pending.dir === 'left' ? 'right' : 'left'}"]`,
    );
    const fallback = card.querySelector<HTMLButtonElement>('[data-action="rotate"]');
    const target =
      preferred !== null && !preferred.disabled
        ? preferred
        : opposite !== null && !opposite.disabled
          ? opposite
          : fallback;
    target?.focus();
  }, [items]);

  const busy = progress !== null;

  const onDragOver = (e: DragEvent<HTMLLIElement>, id: string): void => {
    if (dragId === null || busy) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = e.currentTarget.getBoundingClientRect();
    const side = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
    if (dropAt === null || dropAt.id !== id || dropAt.side !== side) setDropAt({ id, side });
  };
  const onDrop = (e: DragEvent<HTMLLIElement>, id: string): void => {
    if (dragId === null || busy) return;
    e.preventDefault();
    e.stopPropagation();
    reorder(dragId, id, dropAt?.id === id ? dropAt.side : 'before');
    setDragId(null);
    setDropAt(null);
  };

  const generate = async (): Promise<void> => {
    if (items.length === 0 || progress !== null) return;
    invalidate();
    const snapshot = items;
    const abort = new AbortController();
    controller.current = abort;
    setProgress({ done: 0, total: snapshot.length });
    const name = (fileName.trim() || 'images').replace(/\.pdf$/i, '');
    let ItemError: (typeof import('../../core/pdfgen/images-to-pdf.ts'))['ImageItemError'] | null =
      null;
    try {
      const mod = await import('../../core/pdfgen/images-to-pdf.ts');
      ItemError = mod.ImageItemError;
      if (abort.signal.aborted) return;
      const out = await mod.imagesToPdf(
        snapshot.map((i) => ({ file: i.file, rotation: i.rotation })),
        { ...options, title: name },
        { signal: abort.signal, onProgress: (done, total) => setProgress({ done, total }) },
      );
      if (abort.signal.aborted) return;
      const blob = new Blob([out.bytes as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const next: Result = {
        url,
        fileName: `${name}.pdf`,
        size: blob.size,
        pages: out.pages,
      };
      resultRef.current = next;
      setResult(next);
    } catch (err) {
      if (abort.signal.aborted) return;
      if (ItemError !== null && err instanceof ItemError && snapshot[err.index] !== undefined) {
        const bad = snapshot[err.index];
        setFailedId(bad.id);
        setError(t('compose.itemFailed', { index: err.index + 1, name: bad.file.name }));
      } else {
        setError(t('compose.failed', { detail: err instanceof Error ? err.message : String(err) }));
      }
    } finally {
      if (controller.current === abort) {
        controller.current = null;
        setProgress(null);
      }
    }
  };

  useEffect(
    () => () => {
      controller.current?.abort();
      for (const i of itemsRef.current) URL.revokeObjectURL(i.url);
      if (resultRef.current !== null) URL.revokeObjectURL(resultRef.current.url);
    },
    [],
  );

  const total = useMemo(() => items.reduce((s, i) => s + i.file.size, 0), [items]);
  const progressDone = progress?.done ?? 0;
  const progressTotal = progress?.total ?? 0;

  useEffect(() => {
    onActivity({
      count: items.length,
      busy,
      settled: progressDone,
      total: progressTotal,
    });
  }, [busy, items.length, onActivity, progressDone, progressTotal]);

  // 生成完把结果卡滚进视野：缩略图多的时候它在很下面
  const resultRefEl = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result !== null)
      resultRefEl.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [result]);

  const percent =
    progress === null ? 0 : Math.round((progress.done / Math.max(1, progress.total)) * 100);

  return (
    <div className="panel">
      <div className="panel__body">
        {items.length === 0 ? (
          <DropZone onFiles={addFiles} disabled={busy} kind="images" accept={tool.accept} />
        ) : (
          <>
            <div className="composer__head">
              <div>
                <h2>
                  {tn('compose.count', items.length)} · {formatSize(total)}
                </h2>
                <p className="composer__hint">{t('compose.dragHint')}</p>
              </div>
              <div className="queue__actions">
                <button
                  className="btn btn--ghost"
                  type="button"
                  disabled={busy}
                  onClick={sortByName}
                >
                  {t('compose.sortByName')}
                </button>
                <button className="btn btn--ghost" type="button" disabled={busy} onClick={reverse}>
                  {t('compose.reverse')}
                </button>
                <button className="btn btn--ghost" type="button" disabled={busy} onClick={clear}>
                  {t('compose.clear')}
                </button>
              </div>
            </div>
            <ul ref={listRef} className="thumbs" onDragLeave={() => setDropAt(null)}>
              {items.map((item, index) => {
                const cls = [
                  'thumb',
                  dragId === item.id ? 'thumb--dragging' : '',
                  dropAt?.id === item.id ? `thumb--${dropAt.side}` : '',
                  failedId === item.id ? 'thumb--failed' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                const namedParams = { index: index + 1, name: item.file.name };
                return (
                  <li
                    key={item.id}
                    data-thumb-id={item.id}
                    className={cls}
                    draggable={!busy}
                    onDragStart={(e) => {
                      if (busy) return;
                      setDragId(item.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', item.id);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setDropAt(null);
                    }}
                    onDragOver={(e) => onDragOver(e, item.id)}
                    onDrop={(e) => onDrop(e, item.id)}
                  >
                    <div className="thumb__frame">
                      <img
                        src={item.url}
                        alt=""
                        style={{ transform: `rotate(${item.rotation}deg)` }}
                        onLoad={(e) => {
                          const { naturalWidth, naturalHeight } = e.currentTarget;
                          if (naturalWidth <= 0 || naturalHeight <= 0) return;
                          setItems((prev) =>
                            prev.map((i) =>
                              i.id === item.id
                                ? { ...i, width: naturalWidth, height: naturalHeight }
                                : i,
                            ),
                          );
                        }}
                      />
                      <span className="thumb__index">{index + 1}</span>
                    </div>
                    <span className="thumb__name" title={item.file.name}>
                      {item.file.name}
                    </span>
                    <span className="thumb__meta">
                      {item.width !== undefined && item.height !== undefined
                        ? `${item.width} × ${item.height} · `
                        : ''}
                      {formatSize(item.file.size)}
                    </span>
                    <div className="thumb__tools">
                      <button
                        type="button"
                        data-move="left"
                        title={t('compose.moveLeft')}
                        aria-label={t('compose.moveLeft.named', namedParams)}
                        disabled={busy || index === 0}
                        onClick={() => move(item.id, -1)}
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        data-action="rotate"
                        title={t('compose.rotate')}
                        aria-label={t('compose.rotate.named', namedParams)}
                        disabled={busy}
                        onClick={() => rotate(item.id)}
                      >
                        ⟳
                      </button>
                      <button
                        type="button"
                        title={t('compose.remove')}
                        aria-label={t('compose.remove.named', namedParams)}
                        disabled={busy}
                        onClick={() => remove(item.id)}
                      >
                        ×
                      </button>
                      <button
                        type="button"
                        data-move="right"
                        title={t('compose.moveRight')}
                        aria-label={t('compose.moveRight.named', namedParams)}
                        disabled={busy || index === items.length - 1}
                        onClick={() => move(item.id, 1)}
                      >
                        →
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <DropZone
              onFiles={addFiles}
              compact
              disabled={busy}
              kind="images"
              accept={tool.accept}
            />
          </>
        )}
      </div>

      {/* 只露出「页面」；纸张固定时才需要「方向」；页边距和图片质量收进「更多选项」 */}
      <div className="panel__bar imgopts" role="group" aria-label={t('compose.settings')}>
        <div className="imgopts__main">
          <span className="imgopts__label">{t('compose.pageSize')}</span>
          <Segmented
            compact
            disabled={busy}
            name={t('compose.pageSize')}
            values={PAGE_SIZES}
            value={options.pageSize}
            label={(v) => t(`compose.pageSize.${v}` as MessageKey)}
            hint={(v) => t(`compose.pageSize.${v}.hint` as MessageKey)}
            onChange={(v) => setOption('pageSize', v)}
          />
          {options.pageSize !== 'fit' && (
            <Segmented
              compact
              disabled={busy}
              name={t('compose.orientation')}
              values={ORIENTATIONS}
              value={options.orientation}
              label={(v) => t(`compose.orientation.${v}` as MessageKey)}
              hint={(v) => t(`compose.orientation.${v}` as MessageKey)}
              onChange={(v) => setOption('orientation', v)}
            />
          )}
        </div>
        <PanelMore
          open={moreOpen}
          changed={options.margin !== DEFAULT.margin || options.quality !== DEFAULT.quality}
          controls="images-to-pdf-more"
          onToggle={() => setMoreOpen((v) => !v)}
        />
      </div>
      <p className="panel__hint">{t(`compose.pageSize.${options.pageSize}.hint` as MessageKey)}</p>
      {moreOpen && (
        <div className="advanced imgopts__more" id="images-to-pdf-more">
          <div className="field__row">
            <span>{t('compose.margin')}</span>
            <Segmented
              compact
              disabled={busy}
              name={t('compose.margin')}
              values={MARGINS}
              value={options.margin}
              label={(v) => t(`compose.margin.${v}` as MessageKey)}
              hint={(v) => t(`compose.margin.${v}` as MessageKey)}
              onChange={(v) => setOption('margin', v)}
            />
          </div>
          <div className="field__row">
            <span>{t('compose.quality')}</span>
            <Segmented
              compact
              disabled={busy}
              name={t('compose.quality')}
              values={QUALITIES}
              value={options.quality}
              label={(v) => t(`compose.quality.${v}` as MessageKey)}
              hint={(v) => t(`compose.quality.${v}.hint` as MessageKey)}
              onChange={(v) => setOption('quality', v)}
            />
          </div>
          <p className="field__hint">
            {t(`compose.quality.${options.quality}.hint` as MessageKey)}
          </p>
        </div>
      )}

      <div className="panel__bar panel__bar--solo composer__bar">
        <label className="composer__name">
          <span>{t('compose.fileName')}</span>
          <input
            type="text"
            value={fileName}
            disabled={busy}
            placeholder="images"
            onChange={(e) => {
              setNameTouched(true);
              setFileName(e.target.value);
              invalidate();
            }}
          />
          <span className="composer__ext">.pdf</span>
        </label>
        {progress === null ? (
          <button
            className="btn btn--primary"
            type="button"
            disabled={items.length === 0}
            onClick={() => void generate()}
          >
            {t('compose.generate')}
          </button>
        ) : (
          <button
            className="btn btn--ghost"
            type="button"
            onClick={() => controller.current?.abort()}
          >
            {t('compose.cancel')}
          </button>
        )}
      </div>

      {progress !== null && (
        <div className="composer__progress">
          <div
            className="bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label={t('compose.generate')}
          >
            <div className="bar__fill" style={{ width: `${percent}%` }} />
          </div>
          <span>
            {t('compose.generating', {
              done: Math.min(progress.done + 1, progress.total),
              total: progress.total,
            })}
          </span>
        </div>
      )}
      {error !== null && (
        <div className="composer__result">
          <p className="composer__error" role="alert">
            {error}
          </p>
        </div>
      )}
      {result !== null && (
        <div className="composer__result" role="status" ref={resultRefEl}>
          <p>{t('compose.done', { pages: result.pages, size: formatSize(result.size) })}</p>
          <a className="btn btn--primary" href={result.url} download={result.fileName}>
            {t('compose.download')}
          </a>
        </div>
      )}
    </div>
  );
});
