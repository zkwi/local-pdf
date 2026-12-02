import { Fragment, memo, useCallback, useEffect, useMemo, useState } from 'react';
import { canEncode } from '../../core/image/encode.ts';
import { directoryOf } from '../../core/image/plan.ts';
import { isSvgItem, useImageBatch } from '../../hooks/useImageBatch.ts';
import type { ImageItem } from '../../hooks/useImageBatch.ts';
import { useI18n } from '../../i18n/index.tsx';
import type { MessageKey } from '../../i18n/index.tsx';
import { DropZone } from '../DropZone.tsx';
import { formatSize } from '../format.ts';
import { fixSettings, IMAGE_DEFAULTS, toJob } from '../image-settings.ts';
import type { ImageSettings } from '../image-settings.ts';
import { useStored } from '../persist.ts';
import { useFileSink, useShell } from '../shell.tsx';
import { acceptsFile } from '../tools.ts';
import type { ImageToolId, Tool, ToolActivity } from '../tools.ts';
import { triggerDownload, zipBlobs } from '../zip.ts';
import { CompareDialog } from './CompareDialog.tsx';
import { ImageOptions } from './ImageOptions.tsx';
import { ImageRow } from './ImageRow.tsx';

const ZIP_NAMES: Record<ImageToolId, string> = {
  'compress-images': 'compressed-images.zip',
  'convert-images': 'converted-images.zip',
  'resize-images': 'resized-images.zip',
};

/** 手机浏览器（尤其 iOS）单张画布约 1600 万像素就分配不出来 */
const MAX_PIXELS_DESKTOP = 50_000_000;
const MAX_PIXELS_MOBILE = 16_000_000;

/** 桌面端同时处理几张：核数的一半，最多 3 张（PNG 减色是纯计算，几乎按核数线性变快）；手机一张一张来 */
const desktopLanes = (): number =>
  Math.min(3, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)));

/** 底栏摘要里用不换行空格连数字与单位，避免窄屏在数值和单位间折行 */
const formatInlineSize = (bytes: number): string => formatSize(bytes).replace(' ', '\u00A0');

/** 三个图片工具共享一次 WebP 编码探测，不在挂载时重复建画布 */
let webpProbe: Promise<boolean> | null = null;
const probeWebp = (): Promise<boolean> => (webpProbe ??= canEncode('webp'));

export interface ImageBatchSummary {
  readonly rasterCount: number;
  readonly svgCount: number;
  readonly before: number;
  readonly after: number;
  readonly svgAfter: number;
  readonly totalAfter: number;
}

/** 矢量图 SVG 和位图比体积没有意义，汇总时分开统计位图增减与 SVG 数量和输出大小 */
export function summarizeImageBatch(finished: readonly ImageItem[]): ImageBatchSummary {
  let rasterCount = 0;
  let svgCount = 0;
  let before = 0;
  let after = 0;
  let svgAfter = 0;
  for (const item of finished) {
    const outSize = item.result?.blob.size ?? 0;
    if (isSvgItem(item)) {
      svgCount++;
      svgAfter += outSize;
    } else {
      rasterCount++;
      before += item.file.size;
      after += outSize;
    }
  }
  return { rasterCount, svgCount, before, after, svgAfter, totalAfter: after + svgAfter };
}

interface ImageToolProps {
  readonly tool: Tool & { readonly id: ImageToolId };
  readonly active: boolean;
  readonly mobile: boolean;
  readonly onActivity: (id: ImageToolId, activity: ToolActivity) => void;
}

/**
 * 图片压缩 / 格式转换 / 改尺寸：同一个组件，按工具换设置。
 * 拖进来就在 Worker 里一张张处理（useImageBatch）；改了设置，已有结果作废并按新设置重做。
 */
export const ImageTool = memo(function ImageTool({
  tool,
  active,
  mobile,
  onActivity,
}: ImageToolProps) {
  const { t, tn } = useI18n();
  const { toast } = useShell();
  const storedOptions = useMemo(() => ({ fix: fixSettings(tool.id) }), [tool.id]);
  const [settings, setSettings] = useStored<ImageSettings>(
    `local-pdf.${tool.id}`,
    IMAGE_DEFAULTS[tool.id],
    storedOptions,
  );
  const [webp, setWebp] = useState(true);
  const [zipping, setZipping] = useState(false);
  const [compareId, setCompareId] = useState<string | null>(null);
  const job = useMemo(() => toJob(settings, tool.id), [settings, tool.id]);
  const batch = useImageBatch({
    prefix: `img-${tool.id}`,
    job,
    maxPixels: mobile ? MAX_PIXELS_MOBILE : MAX_PIXELS_DESKTOP,
    lanes: mobile ? 1 : desktopLanes(),
  });
  const {
    items,
    finished,
    busy,
    pending,
    settled,
    add,
    patch,
    remove: batchRemove,
    clear: batchClear,
    retry,
  } = batch;

  useEffect(() => {
    let alive = true;
    void probeWebp().then((ok) => {
      if (alive) setWebp(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  // 浏览器不能编码 WebP 时同步回写 settings.output，避免界面显示 JPG/原格式但底层仍按 WebP 跑
  useEffect(() => {
    if (!webp && settings.output === 'webp') {
      const fallback = tool.id === 'convert-images' ? 'jpeg' : 'keep';
      setSettings((prev) => (prev.output === 'webp' ? { ...prev, output: fallback } : prev));
    }
  }, [setSettings, settings.output, tool.id, webp]);

  const update = useCallback(
    (change: Partial<ImageSettings>): void => {
      setSettings((prev) => {
        const keys = Object.keys(change) as (keyof ImageSettings)[];
        if (keys.every((key) => prev[key] === change[key])) return prev;
        return { ...prev, ...change };
      });
    },
    [setSettings],
  );

  const addFiles = useCallback(
    (files: readonly File[]): boolean => {
      const images = files.filter((file) => acceptsFile(tool, file));
      const rejected = files.length - images.length;
      if (rejected > 0) toast(tn('drop.unsupported', rejected));
      add(images);
      return files.length > 0;
    },
    [add, tn, toast, tool],
  );
  useFileSink(active, addFiles);

  const remove = useCallback(
    (id: string): void => {
      batchRemove(id);
      setCompareId((current) => (current === id ? null : current));
    },
    [batchRemove],
  );

  const clear = useCallback((): void => {
    batchClear();
    setCompareId(null);
  }, [batchClear]);

  const onMeasured = useCallback(
    (id: string, width: number, height: number) =>
      patch(id, (current) => ({ ...current, width, height })),
    [patch],
  );

  const onUnpreviewable = useCallback(
    (id: string) => patch(id, (current) => ({ ...current, previewable: false })),
    [patch],
  );

  const downloadAll = async (): Promise<void> => {
    if (zipping || finished.length === 0) return;
    if (finished.length === 1) {
      const only = finished[0].result;
      if (only !== undefined) triggerDownload(only.url, only.name);
      return;
    }
    setZipping(true);
    try {
      const blob = await zipBlobs(
        finished.map((item) => ({
          name: directoryOf(item.path) + (item.result?.name ?? item.file.name),
          blob: item.result?.blob ?? item.file,
        })),
      );
      const url = URL.createObjectURL(blob);
      triggerDownload(url, ZIP_NAMES[tool.id]);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast(t('queue.zipFailed'));
    } finally {
      setZipping(false);
    }
  };

  useEffect(() => {
    onActivity(tool.id, { count: items.length, busy, settled, total: items.length });
  }, [busy, items.length, onActivity, settled, tool.id]);

  const totalSize = useMemo(() => items.reduce((sum, item) => sum + item.file.size, 0), [items]);
  const summary = useMemo(() => summarizeImageBatch(finished), [finished]);
  const failedCount = useMemo(
    () => items.filter((item) => item.status === 'failed').length,
    [items],
  );
  const skippedCount = useMemo(
    () => items.filter((item) => item.status === 'skipped').length,
    [items],
  );
  const compareItem = items.find((item) => item.id === compareId);
  const progressPercent = items.length > 0 ? Math.round((settled / items.length) * 100) : 0;

  const extraIssues: string[] = [];
  if (failedCount > 0) extraIssues.push(tn('img.summary.failed', failedCount));
  if (skippedCount > 0) extraIssues.push(tn('img.summary.skipped', skippedCount));

  return (
    <div className="panel">
      <div className="panel__body">
        {items.length === 0 ? (
          <DropZone onFiles={addFiles} kind="image-tools" accept={tool.accept} folder={!mobile} />
        ) : (
          <>
            {/* 只有一个「清空」：和标题放一行，说明另起一行，手机上不用单独占一整行 */}
            <div className="composer__head composer__head--inline">
              <h2>
                {tn('img.count', items.length)} · {formatSize(totalSize)}
              </h2>
              <button className="btn btn--ghost" type="button" onClick={clear}>
                {t('compose.clear')}
              </button>
              <p className="composer__hint">{t('img.listHint')}</p>
            </div>
            <ul className="imglist">
              {items.map((item) => (
                <ImageRow
                  key={item.id}
                  item={item}
                  tool={tool.id}
                  busy={busy}
                  onCompare={setCompareId}
                  onRemove={remove}
                  onRetry={retry}
                  onMeasured={onMeasured}
                  onUnpreviewable={onUnpreviewable}
                />
              ))}
            </ul>
            <DropZone
              onFiles={addFiles}
              compact
              kind="image-tools"
              accept={tool.accept}
              folder={!mobile}
            />
          </>
        )}
      </div>

      <ImageOptions tool={tool.id} settings={settings} onChange={update} webp={webp} />

      {items.length > 0 && (
        <div className="panel__bar panel__bar--solo imgbar">
          {busy && (
            <div
              className="imgbar__progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPercent}
              aria-label={t(`tool.${tool.id}.title` as MessageKey)}
            >
              <div className="imgbar__fill" style={{ width: `${progressPercent}%` }} />
            </div>
          )}
          <p className="imgbar__summary" role="status" aria-live={busy ? 'off' : 'polite'}>
            {busy ? (
              t('img.processing', { done: settled, total: items.length })
            ) : finished.length > 0 ? (
              <>
                {summary.rasterCount > 0 ? (
                  <>
                    {t('img.summary.done', {
                      count: summary.rasterCount,
                      before: formatInlineSize(summary.before),
                      after: formatInlineSize(summary.after),
                    })}
                    {summary.before > 0 && (
                      <>
                        {' '}
                        <b
                          className={
                            summary.after <= summary.before ? 'saving' : 'saving saving--worse'
                          }
                        >
                          {summary.after <= summary.before
                            ? t('img.saved', {
                                percent: Math.round((1 - summary.after / summary.before) * 100),
                              })
                            : t('img.grew', {
                                percent: Math.round((summary.after / summary.before - 1) * 100),
                              })}
                        </b>
                      </>
                    )}
                    {summary.svgCount > 0 && (
                      <>
                        {' · '}
                        <span className="nowrap">
                          {tn('img.summary.svg', summary.svgCount, {
                            size: formatInlineSize(summary.svgAfter),
                          })}
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  t('img.summary.doneSimple', {
                    count: summary.svgCount,
                    size: formatInlineSize(summary.totalAfter),
                  })
                )}
                {extraIssues.map((issue) => (
                  <Fragment key={issue}>
                    {' · '}
                    <span className="nowrap">{issue}</span>
                  </Fragment>
                ))}
              </>
            ) : extraIssues.length > 0 ? (
              extraIssues.map((issue, index) => (
                <Fragment key={issue}>
                  {index > 0 && ' · '}
                  <span className="nowrap">{issue}</span>
                </Fragment>
              ))
            ) : (
              tn('img.count', items.length)
            )}
          </p>
          <div className="imgbar__actions">
            {busy ? (
              <button className="btn btn--ghost" type="button" onClick={batch.stop}>
                {t('img.stop')}
              </button>
            ) : (
              pending > 0 && (
                <button className="btn btn--primary" type="button" onClick={batch.resume}>
                  {tn('img.startMore', pending)}
                </button>
              )
            )}
            {finished.length > 0 && (
              <button
                className={`btn ${busy || pending > 0 ? 'btn--ghost' : 'btn--primary'}`}
                type="button"
                disabled={zipping}
                onClick={() => void downloadAll()}
              >
                {zipping
                  ? t('queue.zipping')
                  : finished.length === 1
                    ? t('img.download')
                    : t('img.downloadAll', { count: finished.length })}
              </button>
            )}
          </div>
        </div>
      )}

      {compareItem?.result !== undefined && (
        <CompareDialog
          name={compareItem.file.name}
          original={{
            url: compareItem.url,
            size: compareItem.file.size,
            width: compareItem.width,
            height: compareItem.height,
            label: t('img.compare.original'),
          }}
          result={{
            url: compareItem.result.url,
            size: compareItem.result.blob.size,
            width: compareItem.result.width,
            height: compareItem.result.height,
            label: t('img.compare.result'),
          }}
          onClose={() => setCompareId(null)}
        />
      )}
    </div>
  );
});
