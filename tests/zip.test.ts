import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { packPageImageBlobs } from '../src/core/converter/images.ts';
import { crc32 } from '../src/core/util/crc32.ts';
import {
  sanitizeZipEntryName,
  uniqueNames as coreUniqueNames,
  zipBlobs as coreZipBlobs,
} from '../src/core/util/zip.ts';
import { uniqueNames, zipBlobs } from '../src/ui/zip.ts';

describe('打包下载', () => {
  it('src/ui/zip.ts 从 src/core/util/zip.ts 重导出同一实现', () => {
    expect(uniqueNames).toBe(coreUniqueNames);
    expect(zipBlobs).toBe(coreZipBlobs);
  });

  it('同名文件在扩展名前加序号', () => {
    expect(uniqueNames(['a.docx', 'a.docx', 'b', 'b', 'a.docx'])).toEqual([
      'a.docx',
      'a (2).docx',
      'b',
      'b (2)',
      'a (3).docx',
    ]);
  });

  it('避免已有 "(2)" 造成的重名碰撞，且含点目录与点文件不误拆扩展名', () => {
    const forward = uniqueNames(['a.jpg', 'a.jpg', 'a (2).jpg']);
    expect(new Set(forward).size).toBe(3);
    expect(forward.slice(0, 2)).toEqual(['a.jpg', 'a (2).jpg']);

    expect(uniqueNames(['a (2).jpg', 'a.jpg', 'a.jpg'])).toEqual([
      'a (2).jpg',
      'a.jpg',
      'a (3).jpg',
    ]);

    expect(uniqueNames(['v1.0/README', 'v1.0/README'])).toEqual(['v1.0/README', 'v1.0/README (2)']);
    expect(uniqueNames(['v1.0/doc.pdf', 'v1.0/doc.pdf'])).toEqual([
      'v1.0/doc.pdf',
      'v1.0/doc (2).pdf',
    ]);
    expect(uniqueNames(['dir/.env', 'dir/.env'])).toEqual(['dir/.env', 'dir/.env (2)']);
  });

  it('中文文件名带 UTF-8 标记、目录结构原样保留，空文件也能打包', async () => {
    const zip = await zipBlobs([
      { name: '相册/2024/照片.jpg', blob: new Blob([new Uint8Array([1, 2, 3, 4])]) },
      { name: 'empty.txt', blob: new Blob([]) },
    ]);
    const bytes = new Uint8Array(await zip.arrayBuffer());
    const files = unzipSync(bytes);
    expect(Object.keys(files).sort()).toEqual(['empty.txt', '相册/2024/照片.jpg']);
    expect([...files['相册/2024/照片.jpg']]).toEqual([1, 2, 3, 4]);
    expect(files['empty.txt'].length).toBe(0);
    // 第一个本地文件头的通用标志：中文名打了 UTF-8 位，CRC 与内容一致
    const view = new DataView(bytes.buffer);
    expect(view.getUint16(6, true) & 0x0800).toBe(0x0800);
    expect(view.getUint32(14, true)).toBe(crc32(new Uint8Array([1, 2, 3, 4])));
  });

  it('只存储不压缩，内容原样，重名的各自保留', async () => {
    const zip = await zipBlobs([
      { name: 'x.txt', blob: new Blob(['hello']) },
      { name: 'x.txt', blob: new Blob(['world']) },
    ]);
    expect(zip.type).toBe('application/zip');
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(files).sort()).toEqual(['x (2).txt', 'x.txt']);
    expect(new TextDecoder().decode(files['x.txt'])).toBe('hello');
    expect(new TextDecoder().decode(files['x (2).txt'])).toBe('world');
  });

  it('规范化 ZIP 条目路径：拦截反斜杠、.. 穿越、前导斜杠与盘符，空路径回退 file', async () => {
    expect(sanitizeZipEntryName('foo\\..\\..\\bar\\a.png')).toBe('foo/bar/a.png');
    expect(sanitizeZipEntryName('../../etc/passwd')).toBe('etc/passwd');
    expect(sanitizeZipEntryName('///abs/./path/img.jpg')).toBe('abs/path/img.jpg');
    expect(sanitizeZipEntryName('C:\\Users\\demo\\doc.pdf')).toBe('Users/demo/doc.pdf');
    expect(sanitizeZipEntryName('D:relative.txt')).toBe('relative.txt');
    expect(sanitizeZipEntryName('../C:/evil.txt')).toBe('evil.txt');
    expect(sanitizeZipEntryName('..')).toBe('file');
    expect(sanitizeZipEntryName('///C:\\.')).toBe('file');

    const zip = await zipBlobs([
      { name: 'foo\\..\\..\\bar\\a.png', blob: new Blob(['1']) },
      { name: '../../etc/passwd', blob: new Blob(['2']) },
      { name: '/leading/slash.txt', blob: new Blob(['3']) },
      { name: 'C:\\drive\\report.pdf', blob: new Blob(['4']) },
      { name: '..', blob: new Blob(['5']) },
      { name: 'C:\\', blob: new Blob(['6']) },
    ]);
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(Object.keys(files).sort()).toEqual([
      'drive/report.pdf',
      'etc/passwd',
      'file',
      'file (2)',
      'foo/bar/a.png',
      'leading/slash.txt',
    ]);
  });

  it('packPageImageBlobs 零拷贝打包页 Blob（单页直出、多页打 ZIP）', async () => {
    const b1 = new Blob([new Uint8Array([10, 20, 30])], { type: 'image/png' });
    const single = await packPageImageBlobs([{ index: 0, blob: b1 }], 1, 'report', 'png');
    expect(single.kind).toBe('image');
    expect(single.fileName).toBe('report.png');
    expect(single.blob).toBe(b1);

    const b2 = new Blob([new Uint8Array([40, 50, 60])], { type: 'image/jpeg' });
    const multi = await packPageImageBlobs(
      [
        { index: 0, blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }) },
        { index: 2, blob: b2 },
      ],
      3,
      'report',
      'jpeg',
    );
    expect(multi.kind).toBe('image-bundle');
    expect(multi.fileName).toBe('report.images.zip');
    const files = unzipSync(new Uint8Array(await multi.blob.arrayBuffer()));
    expect(Object.keys(files).sort()).toEqual(['report-01.jpg', 'report-03.jpg']);
    expect([...files['report-03.jpg']]).toEqual([40, 50, 60]);
  });
});
