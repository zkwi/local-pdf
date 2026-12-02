/**
 * 主线程把画布交给图片 Worker 的载体：
 * 优先走 ImageBitmap 零拷贝移交，环境不支持时平滑回退为 PNG Blob。
 */
export type CanvasTransferSource =
  | {
      readonly bitmap: ImageBitmap;
      readonly file?: undefined;
      readonly width: number;
      readonly height: number;
    }
  | {
      readonly file: Blob;
      readonly bitmap?: undefined;
      readonly width: number;
      readonly height: number;
    };

/** 判断当前环境是否支持从 OffscreenCanvas 产出可转移的 ImageBitmap */
export function canCreateTransferableBitmap(canvas?: OffscreenCanvas): boolean {
  if (typeof ImageBitmap === 'undefined') return false;
  if (canvas !== undefined && typeof canvas.transferToImageBitmap === 'function') return true;
  if (
    typeof OffscreenCanvas !== 'undefined' &&
    typeof OffscreenCanvas.prototype.transferToImageBitmap === 'function'
  ) {
    return true;
  }
  return typeof createImageBitmap === 'function';
}

/**
 * 把主线程已画好的 OffscreenCanvas 转成可送进图片 Worker 的输入：
 * 优先 canvas.transferToImageBitmap()（零拷贝移交），其次 createImageBitmap(canvas)；
 * 不支持或产出失败时平滑回退为 PNG Blob。无论成功、失败或取消都会释放原画布。
 */
export async function canvasToTransferSource(
  canvas: OffscreenCanvas,
  preferBitmap = true,
  signal?: AbortSignal,
): Promise<CanvasTransferSource> {
  const { width, height } = canvas;
  let pendingBitmap: ImageBitmap | undefined;
  const closePending = (): void => {
    pendingBitmap?.close();
    pendingBitmap = undefined;
  };
  try {
    signal?.throwIfAborted();
    if (preferBitmap && canCreateTransferableBitmap(canvas)) {
      try {
        if (typeof canvas.transferToImageBitmap === 'function') {
          try {
            pendingBitmap = canvas.transferToImageBitmap();
          } catch {
            pendingBitmap = undefined;
          }
        }
        if (pendingBitmap === undefined && typeof createImageBitmap === 'function') {
          pendingBitmap = await createImageBitmap(canvas);
        }
        if (pendingBitmap !== undefined && pendingBitmap.width > 0 && pendingBitmap.height > 0) {
          const bitmap = pendingBitmap;
          if (signal?.aborted) {
            closePending();
            signal.throwIfAborted();
          }
          pendingBitmap = undefined;
          return { bitmap, width, height };
        }
        closePending();
      } catch (error) {
        closePending();
        if (signal?.aborted) throw error;
        // 产出 ImageBitmap 失败时平滑退回 PNG Blob
      }
    }
    const file = await canvas.convertToBlob({ type: 'image/png' });
    signal?.throwIfAborted();
    return { file, width, height };
  } finally {
    closePending();
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * 主线程兜底解码：有些格式 createImageBitmap 解不了，但浏览器的 <img> 能显示
 * （比如 Safari 里的 HEIC、TIFF）。先用 <img> 画到 OffscreenCanvas，再优先以
 * ImageBitmap 零拷贝移交给图片 Worker（不支持时回退 PNG Blob）。
 * 需要 DOM，只能在主线程调用。
 */
export async function decodeWithImage(
  file: Blob,
  maxPixels: number,
  signal?: AbortSignal,
  preferBitmap = true,
): Promise<CanvasTransferSource> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    signal?.throwIfAborted();
    const { naturalWidth: width, naturalHeight: height } = img;
    if (!(width > 0 && height > 0)) throw new Error('image not decoded');
    // 超过像素上限的在这里就缩小，再移交给 Worker 接着处理
    const scale = Math.min(1, Math.sqrt(maxPixels / (width * height)));
    let canvas: OffscreenCanvas | null = new OffscreenCanvas(
      Math.max(1, Math.round(width * scale)),
      Math.max(1, Math.round(height * scale)),
    );
    try {
      const ctx = canvas.getContext('2d');
      if (ctx === null) throw new Error('canvas 2d context unavailable');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const ready = canvas;
      canvas = null;
      return await canvasToTransferSource(ready, preferBitmap, signal);
    } finally {
      if (canvas !== null) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
