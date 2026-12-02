import { zipBlobs } from '../core/util/zip.ts';
import type { ZipEntry } from '../core/util/zip.ts';

export { uniqueNames, zipBlobs } from '../core/util/zip.ts';
export type { ZipEntry } from '../core/util/zip.ts';

export function triggerDownload(url: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
}

/** 打包后触发下载；对象 URL 等浏览器接手后再回收 */
export async function downloadAsZip(entries: readonly ZipEntry[], zipName: string): Promise<void> {
  const url = URL.createObjectURL(await zipBlobs(entries));
  triggerDownload(url, zipName);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
