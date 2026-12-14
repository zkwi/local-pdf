import { isJpeg, isPng, parseJpeg } from './jpeg.ts';

/**
 * 只看文件头判断图片格式、尺寸、会不会带透明、是不是动图。
 * 不解码像素：列表里先显示格式和尺寸，动图在处理前就能提示会跳过。
 * 扩展名不可信（微信存下来的 .jpg 常常是 PNG 或 WebP），一律以文件头为准。
 */

export type SourceFormat =
  'jpeg' | 'png' | 'webp' | 'gif' | 'bmp' | 'avif' | 'heic' | 'tiff' | 'ico' | 'svg' | 'unknown';

export interface ImageHeader {
  readonly format: SourceFormat;
  /** 文件里存的像素尺寸（JPEG 未按 EXIF 方向转过） */
  readonly width?: number;
  readonly height?: number;
  /** 文件头声明了透明通道；是否真有透明像素要解码后才知道 */
  readonly mayHaveAlpha: boolean;
  /** 多帧 GIF、APNG、动画 WebP、AVIF 序列 */
  readonly animated: boolean;
  /** JPEG 的 EXIF 方向，1 表示不用转 */
  readonly orientation: number;
}

const UNKNOWN: ImageHeader = {
  format: 'unknown',
  mayHaveAlpha: true,
  animated: false,
  orientation: 1,
};

const ascii = (bytes: Uint8Array, start: number, length: number): string =>
  String.fromCharCode(...bytes.subarray(start, start + length));

export function sniffImage(bytes: Uint8Array): ImageHeader {
  if (isJpeg(bytes)) return sniffJpeg(bytes);
  if (isPng(bytes)) return sniffPng(bytes, { offset: 0 });
  if (bytes.length >= 6 && /^GIF8[79]a$/.test(ascii(bytes, 0, 6)))
    return sniffGif(bytes, { offset: 0 });
  if (bytes.length >= 16 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    return sniffWebp(bytes);
  }
  if (bytes.length >= 26 && bytes[0] === 0x42 && bytes[1] === 0x4d) return sniffBmp(bytes);
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === 'ftyp') return sniffIsoBmff(bytes);
  if (
    bytes.length >= 4 &&
    ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0) ||
      (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0 && bytes[3] === 0x2a))
  ) {
    return { ...UNKNOWN, format: 'tiff' };
  }
  if (bytes.length >= 6 && bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && bytes[3] === 0) {
    return { ...UNKNOWN, format: 'ico' };
  }
  if (looksLikeSvg(bytes)) return { ...UNKNOWN, format: 'svg' };
  return UNKNOWN;
}

/** EXIF 方向 5～8 要把宽高对调，得到摆正后看到的尺寸 */
export function displaySize(header: ImageHeader): { width: number; height: number } | null {
  if (header.width === undefined || header.height === undefined) return null;
  return header.orientation >= 5
    ? { width: header.height, height: header.width }
    : { width: header.width, height: header.height };
}

function sniffJpeg(bytes: Uint8Array): ImageHeader {
  const info = parseJpeg(bytes);
  return {
    format: 'jpeg',
    width: info?.width,
    height: info?.height,
    mayHaveAlpha: false,
    animated: false,
    orientation: info?.orientation ?? 1,
  };
}

/** GIF 的下一块可能仍在首帧数据里，PNG 可按块长直接跳过很大的元数据。 */
interface Cursor {
  offset: number;
  subBlocks?: boolean;
  frames?: number;
}

/** 主线程和 Worker 共用。常规图片只读前 64 KiB，动图识别在块边界续读，不把整张图装进内存。 */
export async function sniffImageFile(file: Blob): Promise<ImageHeader> {
  const first = new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer());
  const scan = isPng(first) ? sniffPng : /^GIF8[79]a$/.test(ascii(first, 0, 6)) ? sniffGif : null;
  if (scan === null) {
    const header = sniffImage(first);
    if (header.format === 'jpeg' && !header.width && first.length < file.size) {
      return sniffImage(new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer()));
    }
    return header;
  }
  const cursor: Cursor = { offset: 0 };
  let header = scan(first, cursor);
  let end = first.length;
  while (end < file.size && cursor.offset < file.size && !header.animated) {
    const start = cursor.offset;
    const chunk = new Uint8Array(await file.slice(start, start + 256 * 1024).arrayBuffer());
    end = start + chunk.length;
    header = scan(chunk, cursor, header);
  }
  return header;
}

/** IHDR 给尺寸和颜色类型，tRNS 表示有透明色，acTL 出现在 IDAT 之前就是 APNG。 */
function sniffPng(bytes: Uint8Array, cursor: Cursor, previous?: ImageHeader): ImageHeader {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = previous?.width;
  let height = previous?.height;
  let alpha = previous?.mayHaveAlpha ?? false;
  let animated = false;
  let offset = previous ? 0 : 8;
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = ascii(bytes, offset + 4, 4);
    if (type === 'IHDR' && offset + 18 <= bytes.length) {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      const colorType = bytes[offset + 17];
      if (colorType === 4 || colorType === 6) alpha = true;
    } else if (type === 'tRNS') {
      alpha = true;
    } else if (type === 'acTL') {
      if (offset + 12 > bytes.length) break;
      animated = view.getUint32(offset + 8) > 1;
    } else if (type === 'IDAT' || type === 'IEND') {
      offset = Infinity;
      break;
    }
    offset += 12 + length;
  }
  cursor.offset += offset;
  return { format: 'png', width, height, mayHaveAlpha: alpha, animated, orientation: 1 };
}

/** 跳过扩展块和图像数据，数到第二个图像描述符就算动图。 */
function sniffGif(bytes: Uint8Array, cursor: Cursor, previous?: ImageHeader): ImageHeader {
  const width = previous?.width ?? (bytes.length >= 10 ? bytes[6] | (bytes[7] << 8) : undefined);
  const height = previous?.height ?? (bytes.length >= 10 ? bytes[8] | (bytes[9] << 8) : undefined);
  let alpha = previous?.mayHaveAlpha ?? false;
  let frames = cursor.frames ?? 0;
  let offset = previous ? 0 : 13;
  if (!previous && bytes[10] & 0x80) offset += 3 * (1 << ((bytes[10] & 0x07) + 1));
  while (offset < bytes.length) {
    const marker = bytes[offset];
    if (cursor.subBlocks) {
      // 每个数据子块以 1 字节长度开头，长度 0 表示结束。跨缓冲区时直接跳到下一个长度字节。
      offset += marker + 1;
      if (marker === 0) cursor.subBlocks = false;
    } else if (marker === 0x21) {
      if (offset + 4 > bytes.length) break;
      if (bytes[offset + 1] === 0xf9 && bytes[offset + 3] & 0x01) alpha = true;
      offset += 2;
      cursor.subBlocks = true;
    } else if (marker === 0x2c) {
      if (offset + 10 > bytes.length) break;
      if (++frames === 2) break;
      const packed = bytes[offset + 9];
      offset += 11; // 图像描述符和 LZW 最小码长
      if (packed & 0x80) offset += 3 * (1 << ((packed & 0x07) + 1));
      cursor.subBlocks = true;
    } else {
      offset = Infinity;
      break;
    }
  }
  cursor.frames = frames;
  cursor.offset += offset;
  return {
    format: 'gif',
    width,
    height,
    mayHaveAlpha: alpha,
    animated: frames > 1,
    orientation: 1,
  };
}

/** WebP 有三种头：VP8（有损，无透明）、VP8L（无损，带透明标志）、VP8X（扩展，带透明和动画标志） */
function sniffWebp(bytes: Uint8Array): ImageHeader {
  const chunk = ascii(bytes, 12, 4);
  const base = { format: 'webp' as const, orientation: 1 };
  if (chunk === 'VP8 ' && bytes.length >= 30) {
    return {
      ...base,
      width: (bytes[26] | (bytes[27] << 8)) & 0x3fff,
      height: (bytes[28] | (bytes[29] << 8)) & 0x3fff,
      mayHaveAlpha: false,
      animated: false,
    };
  }
  if (chunk === 'VP8L' && bytes.length >= 25) {
    const b0 = bytes[21];
    const b1 = bytes[22];
    const b2 = bytes[23];
    const b3 = bytes[24];
    return {
      ...base,
      width: 1 + (((b1 & 0x3f) << 8) | b0),
      height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
      mayHaveAlpha: (b3 & 0x10) !== 0,
      animated: false,
    };
  }
  if (chunk === 'VP8X' && bytes.length >= 30) {
    const flags = bytes[20];
    return {
      ...base,
      width: 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)),
      height: 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)),
      mayHaveAlpha: (flags & 0x10) !== 0,
      animated: (flags & 0x02) !== 0,
    };
  }
  return { ...base, mayHaveAlpha: true, animated: false };
}

function sniffBmp(bytes: Uint8Array): ImageHeader {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = view.getUint32(14, true);
  // 老式 OS/2 头只有 12 字节，宽高是 16 位
  if (headerSize === 12) {
    return {
      format: 'bmp',
      width: view.getUint16(18, true),
      height: view.getUint16(20, true),
      mayHaveAlpha: false,
      animated: false,
      orientation: 1,
    };
  }
  if (bytes.length < 30) return { ...UNKNOWN, format: 'bmp' };
  return {
    format: 'bmp',
    width: Math.abs(view.getInt32(18, true)),
    // 高度为负表示自上而下存储
    height: Math.abs(view.getInt32(22, true)),
    mayHaveAlpha: view.getUint16(28, true) === 32,
    animated: false,
    orientation: 1,
  };
}

/** AVIF / HEIC 都是 ISO BMFF 容器，看 ftyp 里的品牌 */
function sniffIsoBmff(bytes: Uint8Array): ImageHeader {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const boxSize = Math.min(view.getUint32(0), bytes.length);
  const brands = [ascii(bytes, 8, 4)];
  for (let p = 16; p + 4 <= boxSize; p += 4) brands.push(ascii(bytes, p, 4));
  const has = (...names: string[]): boolean => names.some((n) => brands.includes(n));
  if (has('avif', 'avis')) {
    return { ...UNKNOWN, format: 'avif', animated: brands[0] === 'avis' };
  }
  if (has('heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1')) {
    return { ...UNKNOWN, format: 'heic', animated: has('hevc', 'hevx', 'msf1') && !has('heic') };
  }
  return UNKNOWN;
}

function looksLikeSvg(bytes: Uint8Array): boolean {
  const head = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, 2048))
    .replace(/^﻿/, '')
    .trimStart();
  return head.startsWith('<') && /<svg[\s>]/i.test(head);
}
