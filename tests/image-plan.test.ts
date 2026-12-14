import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImageError, processImage } from '../src/core/image/compress.ts';
import { canvasToTransferSource } from '../src/core/image/dom-decode.ts';
import { setJpegDpi } from '../src/core/image/jpeg.ts';
import { PdfDocument } from '../src/core/pdfgen/document.ts';
import { imagesToPdf } from '../src/core/pdfgen/images-to-pdf.ts';
import {
  chooseFormat,
  directoryOf,
  firstFit,
  keepOriginal,
  limitPlan,
  MAX_SIDE,
  outputName,
  planResize,
  searchQuality,
  shrinkFactor,
} from '../src/core/image/plan.ts';
import type { ImageJobOptions } from '../src/core/image/plan.ts';
import { encodePng } from '../src/core/image/png.ts';
import { displaySize, sniffImage, sniffImageFile } from '../src/core/image/sniff.ts';
import {
  ensureSvgNamespace,
  planSvgViewport,
  svgIntrinsicSize,
  svgLength,
} from '../src/core/image/svg.ts';

const base: ImageJobOptions = {
  output: 'keep',
  quality: 'standard',
  targetBytes: 0,
  resize: 'none',
  size: 1920,
  percent: 50,
  exactWidth: 800,
  exactHeight: 800,
  fit: 'cover',
  background: 'keep',
  color: '#ffffff',
  dpi: 0,
  keepUnchanged: false,
};
const photo = { width: 4000, height: 3000 };
const portrait = { width: 3000, height: 4000 };

describe('目标尺寸', () => {
  it('原尺寸不变', () => {
    const plan = planResize(photo, base);
    expect([plan.width, plan.height, plan.changed]).toEqual([4000, 3000, false]);
  });

  it('限制长边：横图竖图都按长边等比缩，比目标小的不放大', () => {
    const o = { ...base, resize: 'long' as const, size: 2000 };
    expect([planResize(photo, o).width, planResize(photo, o).height]).toEqual([2000, 1500]);
    expect([planResize(portrait, o).width, planResize(portrait, o).height]).toEqual([1500, 2000]);
    const small = planResize({ width: 800, height: 600 }, o);
    expect([small.width, small.height, small.changed]).toEqual([800, 600, false]);
  });

  it('指定宽度 / 高度 / 百分比', () => {
    const w = planResize(photo, { ...base, resize: 'width', size: 1000 });
    expect([w.width, w.height]).toEqual([1000, 750]);
    const h = planResize(photo, { ...base, resize: 'height', size: 600 });
    expect([h.width, h.height]).toEqual([800, 600]);
    const p = planResize(photo, { ...base, resize: 'percent', percent: 25 });
    expect([p.width, p.height]).toEqual([1000, 750]);
    // 百分比不超过 100
    const big = planResize(photo, { ...base, resize: 'percent', percent: 300 });
    expect([big.width, big.height, big.changed]).toEqual([4000, 3000, false]);
  });

  it('精确尺寸·裁切填满：居中裁掉多余部分', () => {
    const plan = planResize(photo, { ...base, resize: 'exact', exactWidth: 800, exactHeight: 800 });
    expect([plan.width, plan.height]).toEqual([800, 800]);
    expect([plan.sx, plan.sy, plan.sw, plan.sh]).toEqual([500, 0, 3000, 3000]);
    expect([plan.dx, plan.dy, plan.dw, plan.dh]).toEqual([0, 0, 800, 800]);
  });

  it('精确尺寸·完整放入：等比放进去，上下留边', () => {
    const plan = planResize(photo, {
      ...base,
      resize: 'exact',
      exactWidth: 800,
      exactHeight: 800,
      fit: 'contain',
    });
    expect([plan.width, plan.height, plan.dw, plan.dh, plan.dx, plan.dy]).toEqual([
      800, 800, 800, 600, 0, 100,
    ]);
  });

  it('矢量图可以放大，位图不行', () => {
    const icon = { width: 24, height: 24 };
    const o = { ...base, resize: 'long' as const, size: 512 };
    expect(planResize(icon, o).width).toBe(24);
    expect(planResize(icon, o, true).width).toBe(512);
  });

  it('超过像素上限整体缩小，取景不变', () => {
    const plan = limitPlan(planResize({ width: 10000, height: 8000 }, base), 16_000_000);
    expect(plan.width * plan.height).toBeLessThanOrEqual(16_000_000);
    expect(plan.width / plan.height).toBeCloseTo(1.25, 2);
    expect(plan.changed).toBe(true);
  });
});

describe('输出格式', () => {
  const opaque = { hasAlpha: false, photographic: true, webp: true };
  it('保持原格式：JPEG、PNG、WebP 原样；写不出来的按内容挑', () => {
    expect(chooseFormat('jpeg', 'keep', opaque)).toEqual({ format: 'jpeg', changed: false });
    expect(chooseFormat('png', 'keep', opaque)).toEqual({ format: 'png', changed: false });
    expect(chooseFormat('webp', 'keep', opaque)).toEqual({ format: 'webp', changed: false });
    expect(chooseFormat('avif', 'keep', opaque)).toEqual({ format: 'jpeg', changed: true });
    expect(chooseFormat('bmp', 'keep', { ...opaque, photographic: false })).toEqual({
      format: 'png',
      changed: true,
    });
    // 透明的图永远不会被自动改成 JPEG
    expect(chooseFormat('gif', 'keep', { ...opaque, hasAlpha: true })).toEqual({
      format: 'png',
      changed: true,
    });
  });

  it('浏览器写不了 WebP 时退回 PNG / JPEG', () => {
    const noWebp = { ...opaque, webp: false };
    expect(chooseFormat('webp', 'keep', noWebp)).toEqual({ format: 'jpeg', changed: true });
    expect(chooseFormat('png', 'webp', { ...noWebp, hasAlpha: true })).toEqual({
      format: 'png',
      changed: true,
    });
  });

  it('明确选了格式就照做', () => {
    expect(chooseFormat('png', 'jpeg', { ...opaque, hasAlpha: true }).format).toBe('jpeg');
    expect(chooseFormat('jpeg', 'png', opaque).format).toBe('png');
  });
});

describe('文件名', () => {
  it('换扩展名，去掉非法字符', () => {
    expect(outputName('IMG_0001.HEIC', 'jpeg')).toBe('IMG_0001.jpg');
    expect(outputName('a.b.png', 'webp')).toBe('a.b.webp');
    expect(outputName('无扩展名', 'png')).toBe('无扩展名.png');
    expect(outputName('x:y?.png', 'png')).toBe('x_y_.png');
    expect(outputName('.png', 'png')).toBe('image.png');
  });

  it('相对路径取目录', () => {
    expect(directoryOf('photos/2024/a.jpg')).toBe('photos/2024/');
    expect(directoryOf('a.jpg')).toBe('');
  });
});

describe('按目标大小找画质', () => {
  /** 体积随质量线性增长的假编码器 */
  const fake = (k: number) => async (q: number) => ({ size: Math.round(q * k), q });

  it('最高质量就够小，直接用', async () => {
    const r = await searchQuality(fake(1000), 2000);
    expect(r.fits).toBe(true);
    expect(r.quality).toBe(0.92);
  });

  it('二分找到满足上限的最高质量', async () => {
    const r = await searchQuality(fake(1000), 600);
    expect(r.fits).toBe(true);
    expect(r.result.size).toBeLessThanOrEqual(600);
    expect(r.quality).toBeGreaterThan(0.55);
  });

  it('最低质量还超，标记压不到', async () => {
    const r = await searchQuality(fake(1000), 100);
    expect(r.fits).toBe(false);
    expect(r.quality).toBe(0.3);
  });

  it('PNG 先试最低档快败，满足时二分定位最高可用档', async () => {
    const sizes: Record<number, number> = { 0: 900, 256: 500, 128: 300, 64: 200, 32: 150 };
    const hitCalls: number[] = [];
    const hit = await firstFit(
      [0, 256, 128, 64, 32],
      async (c) => {
        hitCalls.push(c);
        return { size: sizes[c] };
      },
      350,
    );
    expect([hit.candidate, hit.fits]).toEqual([128, true]);
    // 跳过最慢的无损 0（256 已经不满足）
    expect(hitCalls).not.toContain(0);

    const missCalls: number[] = [];
    const miss = await firstFit(
      [0, 256, 128, 64, 32],
      async (c) => {
        missCalls.push(c);
        return { size: sizes[c] };
      },
      50,
    );
    expect([miss.candidate, miss.fits]).toEqual([32, false]);
    // 最低档都不满足时只编码 1 次立刻快败
    expect(missCalls).toEqual([32]);
  });

  it('缩小倍数在 0.5～0.9 之间', () => {
    expect(shrinkFactor(4_000_000, 100_000)).toBe(0.5);
    expect(shrinkFactor(110_000, 100_000)).toBeCloseTo(0.877, 2);
    expect(shrinkFactor(101_000, 100_000)).toBe(0.9);
    expect(shrinkFactor(200_000, 100_000)).toBeCloseTo(0.65, 2);
  });
});

describe('不变大保护', () => {
  const same = {
    sourceFormat: 'png' as const,
    format: 'png' as const,
    planChanged: false,
    backgroundChanged: false,
    originalSize: 100,
  };
  it('格式尺寸都没变、结果不更小时给原图', () => {
    expect(keepOriginal({ ...same, outputSize: 120 })).toBe(true);
    expect(keepOriginal({ ...same, outputSize: 80 })).toBe(false);
  });
  it('要求了改动就照做，哪怕变大', () => {
    expect(keepOriginal({ ...same, outputSize: 120, planChanged: true })).toBe(false);
    expect(keepOriginal({ ...same, outputSize: 120, format: 'jpeg' })).toBe(false);
    expect(keepOriginal({ ...same, outputSize: 120, backgroundChanged: true })).toBe(false);
  });
});

/** 拼一个最小的文件头 */
const bytes = (...parts: (readonly number[] | string)[]): Uint8Array =>
  new Uint8Array(
    parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)),
  );
const u32 = (n: number): number[] => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const pngChunk = (type: string, data: number[]): (readonly number[] | string)[] => [
  u32(data.length),
  type,
  data,
  [0, 0, 0, 0],
];

describe('文件头识别', () => {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdr = (colorType: number) =>
    pngChunk('IHDR', [...u32(640), ...u32(480), 8, colorType, 0, 0, 0]);

  it('PNG：尺寸、透明通道、tRNS、APNG', () => {
    expect(sniffImage(bytes(sig, ...ihdr(2), ...pngChunk('IDAT', [])))).toMatchObject({
      format: 'png',
      width: 640,
      height: 480,
      mayHaveAlpha: false,
      animated: false,
    });
    expect(sniffImage(bytes(sig, ...ihdr(6), ...pngChunk('IDAT', []))).mayHaveAlpha).toBe(true);
    expect(
      sniffImage(bytes(sig, ...ihdr(2), ...pngChunk('tRNS', [0, 0]), ...pngChunk('IDAT', [])))
        .mayHaveAlpha,
    ).toBe(true);
    const apng = bytes(sig, ...ihdr(6), ...pngChunk('acTL', [...u32(3), ...u32(0)]));
    expect(sniffImage(apng).animated).toBe(true);
    const single = bytes(sig, ...ihdr(6), ...pngChunk('acTL', [...u32(1), ...u32(0)]));
    expect(sniffImage(single).animated).toBe(false);
  });

  it('GIF：一帧是静图，两帧是动图，透明色标志', () => {
    const frame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 1, 0, 0];
    const gce = [0x21, 0xf9, 4, 1, 0, 0, 0, 0];
    const head = ['GIF89a', [10, 0, 20, 0, 0, 0, 0]] as const;
    const one = sniffImage(bytes(...head, gce, frame, [0x3b]));
    expect(one).toMatchObject({ format: 'gif', width: 10, height: 20, animated: false });
    expect(one.mayHaveAlpha).toBe(true);
    expect(sniffImage(bytes(...head, frame, frame, [0x3b])).animated).toBe(true);
  });

  it('大 GIF 在首帧跨越 512 KiB 后继续辨认第二帧，不把数据中的逗号误认作帧标记', async () => {
    const header = bytes('GIF89a', [10, 0, 20, 0, 0, 0, 0]);
    const frame = bytes([0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2]);
    const block = new Uint8Array(256).fill(0x2c);
    block[0] = 255;
    const first = new Blob([
      header as BlobPart,
      frame as BlobPart,
      ...Array(2400).fill(block),
      new Uint8Array([0]),
    ]);
    const end = new Uint8Array([0x3b]);
    expect((await sniffImageFile(new Blob([first, end]))).animated).toBe(false);
    const multi = new Blob([first, frame as BlobPart, new Uint8Array([0]), end]);
    expect(await sniffImageFile(multi)).toMatchObject({ animated: true, width: 10, height: 20 });
  });

  it('PNG 跳过大段元数据，仍能识别跨 64 KiB 边界的透明色和 APNG', async () => {
    for (const size of [65483, 720000]) {
      const head = bytes(sig, ...ihdr(2), u32(size), 'iCCP');
      const tail = bytes(...pngChunk('tRNS', [0, 0]), ...pngChunk('acTL', [...u32(2), ...u32(0)]));
      const file = new Blob([head as BlobPart, new Uint8Array(size + 4), tail as BlobPart]);
      expect(await sniffImageFile(file)).toMatchObject({
        animated: true,
        width: 640,
        height: 480,
        mayHaveAlpha: true,
      });
    }
  });

  it('WebP：VP8、VP8L、VP8X 三种头', () => {
    const riff = (chunk: string, data: number[]) =>
      bytes('RIFF', [0, 0, 0, 0], 'WEBP', chunk, [0, 0, 0, 0], data);
    const vp8 = sniffImage(riff('VP8 ', [0, 0, 0, 0x9d, 1, 0x2a, 0x20, 0x03, 0x58, 0x02]));
    expect(vp8).toMatchObject({ width: 800, height: 600, mayHaveAlpha: false });
    // VP8L：宽 100、高 50、带透明
    const w = 99;
    const h = 49;
    const bits = w | (h << 14) | (1 << 28);
    const vp8l = sniffImage(
      riff('VP8L', [
        0x2f,
        bits & 255,
        (bits >>> 8) & 255,
        (bits >>> 16) & 255,
        (bits >>> 24) & 255,
      ]),
    );
    expect(vp8l).toMatchObject({ width: 100, height: 50, mayHaveAlpha: true });
    const vp8x = sniffImage(riff('VP8X', [0x12, 0, 0, 0, 0x1f, 0x03, 0, 0xdf, 0x01, 0]));
    expect(vp8x).toMatchObject({ width: 800, height: 480, mayHaveAlpha: true, animated: true });
  });

  it('BMP、AVIF、HEIC、TIFF、SVG、不认识的', () => {
    const bmpHeader = [0x42, 0x4d, ...new Array(12).fill(0), 40, 0, 0, 0, 100, 0, 0, 0];
    const bmp = sniffImage(bytes(bmpHeader, [0x38, 0xff, 0xff, 0xff, 1, 0, 32, 0]));
    expect(bmp).toMatchObject({ format: 'bmp', width: 100, height: 200, mayHaveAlpha: true });
    expect(sniffImage(bytes(u32(20), 'ftypavif', u32(0), 'mif1')).format).toBe('avif');
    expect(sniffImage(bytes(u32(20), 'ftypavis', u32(0), 'avif')).animated).toBe(true);
    expect(sniffImage(bytes(u32(24), 'ftypheic', u32(0), 'mif1heic')).format).toBe('heic');
    expect(sniffImage(bytes([0x49, 0x49, 0x2a, 0])).format).toBe('tiff');
    const svg = bytes([0xef, 0xbb, 0xbf], '<?xml version="1.0"?>\n<svg xmlns="x">');
    expect(sniffImage(svg).format).toBe('svg');
    expect(sniffImage(bytes('hello world')).format).toBe('unknown');
  });

  it('JPEG 的 EXIF 方向 5～8 宽高对调', () => {
    expect(
      displaySize({
        format: 'jpeg',
        width: 4000,
        height: 3000,
        mayHaveAlpha: false,
        animated: false,
        orientation: 6,
      }),
    ).toEqual({ width: 3000, height: 4000 });
  });
});

describe('JPEG DPI', () => {
  const jfif = bytes(
    [0xff, 0xd8, 0xff, 0xe0, 0, 16],
    'JFIF',
    [0, 1, 1, 0, 0, 1, 0, 1, 0, 0],
    [0xff, 0xd9],
  );
  it('改 JFIF 里的密度', () => {
    const out = setJpegDpi(jfif, 300);
    expect([out[13], (out[14] << 8) | out[15], (out[16] << 8) | out[17]]).toEqual([1, 300, 300]);
    expect(out.length).toBe(jfif.length);
  });
  it('没有 JFIF 段时在 SOI 后插一个', () => {
    const exif = bytes([0xff, 0xd8, 0xff, 0xe1, 0, 4, 0, 0, 0xff, 0xd9]);
    const out = setJpegDpi(exif, 96);
    expect([out[2], out[3], out[13], (out[14] << 8) | out[15]]).toEqual([0xff, 0xe0, 1, 96]);
    expect([...out.subarray(20, 22)]).toEqual([0xff, 0xe1]);
  });

  it('带 EXIF IFD0 XResolution/YResolution/ResolutionUnit 时同步原地更新（小端和大端）', () => {
    const makeExifJpeg = (little: boolean, xDpi: number, yDpi: number, unit: number) => {
      // TIFF 头 8B + IFD count 2B + 3 条目 36B + nextIFD 4B + XRes 8B + YRes 8B = 66B
      const tiff = new Uint8Array(66);
      const v = new DataView(tiff.buffer);
      tiff[0] = little ? 0x49 : 0x4d;
      tiff[1] = little ? 0x49 : 0x4d;
      v.setUint16(2, 42, little);
      v.setUint32(4, 8, little);
      v.setUint16(8, 3, little);
      // 0x011A XResolution RATIONAL @ offset 50
      v.setUint16(10, 0x011a, little);
      v.setUint16(12, 5, little);
      v.setUint32(14, 1, little);
      v.setUint32(18, 50, little);
      // 0x011B YResolution RATIONAL @ offset 58
      v.setUint16(22, 0x011b, little);
      v.setUint16(24, 5, little);
      v.setUint32(26, 1, little);
      v.setUint32(30, 58, little);
      // 0x0128 ResolutionUnit SHORT inline
      v.setUint16(34, 0x0128, little);
      v.setUint16(36, 3, little);
      v.setUint32(38, 1, little);
      v.setUint16(42, unit, little);
      v.setUint32(46, 0, little);
      v.setUint32(50, xDpi, little);
      v.setUint32(54, 1, little);
      v.setUint32(58, yDpi, little);
      v.setUint32(62, 1, little);
      const app1Len = 2 + 6 + tiff.length;
      return bytes(
        [0xff, 0xd8, 0xff, 0xe1, app1Len >> 8, app1Len & 255],
        'Exif',
        [0, 0],
        [...tiff],
        [0xff, 0xd9],
      );
    };
    for (const little of [true, false]) {
      const src = makeExifJpeg(little, 72, 72, 3);
      const beforeCopy = src.slice();
      const out = setJpegDpi(src, 300);
      // 原数组不被原地修改
      expect(src).toEqual(beforeCopy);
      // 插入的 JFIF APP0 为 300 DPI
      expect([out[13], (out[14] << 8) | out[15], (out[16] << 8) | out[17]]).toEqual([1, 300, 300]);
      // EXIF APP1 移至 offset 20，TIFF 起点 = 20 + 4 + 6 = 30
      const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
      const tiff = 30;
      expect(view.getUint32(tiff + 50, little)).toBe(300);
      expect(view.getUint32(tiff + 54, little)).toBe(1);
      expect(view.getUint32(tiff + 58, little)).toBe(300);
      expect(view.getUint32(tiff + 62, little)).toBe(1);
      // ResolutionUnit 从 3（cm）同步更新为 2（inch）
      expect(view.getUint16(tiff + 42, little)).toBe(2);
    }
  });
});

describe('SVG 尺寸与边界', () => {
  it('单位换算', () => {
    expect(svgLength('96')).toBe(96);
    expect(svgLength('1in')).toBe(96);
    expect(svgLength('72pt')).toBe(96);
    expect(svgLength('50%')).toBeNull();
    expect(svgLength('auto')).toBeNull();
  });
  it('width/height 优先，缺了按 viewBox 补，都没有按 300×150；物理单位向上取整防裁边', () => {
    expect(svgIntrinsicSize('<svg width="200" height="100">')).toEqual({ width: 200, height: 100 });
    expect(svgIntrinsicSize('<svg viewBox="0 0 40 20">')).toEqual({ width: 40, height: 20 });
    expect(svgIntrinsicSize('<svg width="80" viewBox="0 0 40 20">')).toEqual({
      width: 80,
      height: 40,
    });
    expect(
      svgIntrinsicSize('<!-- <svg width="1"> --><svg height="10" viewBox="0,0,40,20">'),
    ).toEqual({ width: 20, height: 10 });
    expect(svgIntrinsicSize('<svg>')).toEqual({ width: 300, height: 150 });
    // 10mm = 37.795px, 5mm = 18.898px → 向上取整为 38 × 19
    expect(svgIntrinsicSize('<svg width="10mm" height="5mm">')).toEqual({ width: 38, height: 19 });
  });

  it('自动补齐缺失的 xmlns，已有 xmlns 时不重复添加', () => {
    const fixed = ensureSvgNamespace('<svg width="40" height="20"><rect/></svg>');
    expect(fixed).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect/></svg>',
    );
    const withComment = ensureSvgNamespace(
      '<!-- <svg> -->\n<svg viewBox="0 0 10 10"><path/></svg>',
    );
    expect(withComment).toBe(
      '<!-- <svg> -->\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path/></svg>',
    );
    const existing = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>';
    expect(ensureSvgNamespace(existing)).toBe(existing);
  });

  it('窄长横幅 SVG 走 cover 裁切时通过改写 viewBox 实现，输出尺寸不超 MAX_SIDE', () => {
    const intrinsic = { width: 1000, height: 10 };
    const plan = planResize(
      intrinsic,
      { ...base, resize: 'exact', exactWidth: 1000, exactHeight: 1000, fit: 'cover' },
      true,
    );
    const vp = planSvgViewport('0 0 1000 10', intrinsic, plan);
    expect(vp.width).toBe(1000);
    expect(vp.height).toBe(1000);
    expect(vp.width).toBeLessThanOrEqual(MAX_SIDE);
    expect(vp.height).toBeLessThanOrEqual(MAX_SIDE);
    expect(vp.viewBox).toBe('495 0 10 10');

    // 非零 viewBox 原点 + preserveAspectRatio="none"
    const shifted = planSvgViewport('100 50 200 20', intrinsic, plan, 'none');
    expect(shifted.width).toBe(1000);
    expect(shifted.height).toBe(1000);
    expect(shifted.viewBox).toBe('199 50 2 20');
  });
});

describe('原样保留极速短路', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** 最小合法 JPEG（带 SOF0 尺寸 800×600 和 JFIF 头） */
  const sampleJpeg = bytes(
    [0xff, 0xd8, 0xff, 0xe0, 0, 16],
    'JFIF',
    [0, 1, 1, 0, 0, 1, 0, 1, 0, 0],
    [0xff, 0xc0, 0, 11, 8, 600 >> 8, 600 & 255, 800 >> 8, 800 & 255, 3, 1, 17, 0],
    [0xff, 0xd9],
  );

  it('JPG 命中 keepUnchanged / within-target 时不调用 createImageBitmap 直接返回原图', async () => {
    const decodeSpy = vi.fn(() => Promise.reject(new Error('should not decode')));
    vi.stubGlobal('createImageBitmap', decodeSpy);
    const file = new Blob([sampleJpeg as BlobPart], { type: 'application/octet-stream' });

    const unchanged = await processImage({
      file,
      options: { ...base, output: 'jpeg', keepUnchanged: true },
      maxPixels: 50_000_000,
    });
    expect(decodeSpy).not.toHaveBeenCalled();
    expect(unchanged.kept).toBe(true);
    expect([unchanged.width, unchanged.height]).toEqual([800, 600]);
    expect(unchanged.blob.type).toBe('image/jpeg');
    expect(unchanged.notes.map((n) => n.code)).toEqual(['unchanged']);

    const within = await processImage({
      file,
      options: { ...base, output: 'keep', targetBytes: 1024, dpi: 300 },
      maxPixels: 50_000_000,
    });
    expect(decodeSpy).not.toHaveBeenCalled();
    expect(within.kept).toBe(true);
    expect(within.notes.map((n) => n.code)).toEqual(['within-target']);
    const patched = new Uint8Array(await within.blob.arrayBuffer());
    expect([patched[13], (patched[14] << 8) | patched[15]]).toEqual([1, 300]);
  });

  it('带透明通道 PNG 在 background=keep 时命中短路，在 background=fill 时必须解码检查透明度', async () => {
    const decodeSpy = vi.fn(() => Promise.reject(new Error('decode-triggered')));
    vi.stubGlobal('createImageBitmap', decodeSpy);
    const rgbaPng = encodePng(
      { width: 4, height: 4, data: new Uint8Array(4 * 4 * 4).fill(128) },
      { colors: 0, dpi: 0 },
    ).bytes;
    const file = new Blob([rgbaPng as BlobPart], { type: 'image/png' });

    const fast = await processImage({
      file,
      options: { ...base, output: 'keep', keepUnchanged: true, background: 'keep' },
      maxPixels: 50_000_000,
    });
    expect(decodeSpy).not.toHaveBeenCalled();
    expect(fast.kept).toBe(true);

    await expect(
      processImage({
        file,
        options: { ...base, output: 'keep', keepUnchanged: true, background: 'fill' },
        maxPixels: 50_000_000,
      }),
    ).rejects.toThrow('decode-triggered');
    expect(decodeSpy).toHaveBeenCalledTimes(1);
  });
});

describe('ImageBitmap 零拷贝移交与回退', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** 最小 OffscreenCanvas 替身：支持像素读写、铺底色与可选的 convertToBlob 行为 */
  function installMockCanvas(opts?: { readonly blobType?: string }) {
    class MockOffscreenCanvas {
      width: number;
      height: number;
      readonly pixels: Uint8ClampedArray;
      fillCount = 0;

      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        this.pixels = new Uint8ClampedArray(Math.max(1, width * height) * 4);
      }

      getContext() {
        const self = this;
        return {
          imageSmoothingQuality: 'high',
          globalCompositeOperation: 'source-over',
          fillStyle: '#000000',
          drawImage(source: { alpha?: number }) {
            const alpha = source.alpha ?? 255;
            for (let i = 0; i < self.pixels.length; i += 4) {
              self.pixels[i] = 40;
              self.pixels[i + 1] = 120;
              self.pixels[i + 2] = 200;
              self.pixels[i + 3] = alpha;
            }
          },
          getImageData() {
            return { data: self.pixels };
          },
          save() {},
          restore() {},
          fillRect() {
            if (this.globalCompositeOperation === 'destination-over') {
              self.fillCount++;
              for (let i = 3; i < self.pixels.length; i += 4) self.pixels[i] = 255;
            }
          },
        };
      }

      async convertToBlob(options?: { type?: string }): Promise<Blob> {
        return new Blob([new Uint8Array([1, 2, 3])], {
          type: opts?.blobType ?? options?.type ?? 'image/png',
        });
      }
    }
    vi.stubGlobal('OffscreenCanvas', MockOffscreenCanvas);
  }

  const fakeBitmap = (width: number, height: number, alpha = 255) =>
    ({
      width,
      height,
      alpha,
      close: vi.fn(),
    }) as unknown as ImageBitmap & { close: ReturnType<typeof vi.fn> };

  it('canvasToTransferSource 优先 transferToImageBitmap 并释放原画布', async () => {
    vi.stubGlobal('ImageBitmap', class {});
    const bitmap = fakeBitmap(120, 80);
    const convertToBlob = vi.fn(() => Promise.resolve(new Blob([], { type: 'image/png' })));
    const canvas = {
      width: 120,
      height: 80,
      transferToImageBitmap: vi.fn(() => bitmap),
      convertToBlob,
    } as unknown as OffscreenCanvas;

    const source = await canvasToTransferSource(canvas, true);
    expect(source.bitmap).toBe(bitmap);
    expect(source.file).toBeUndefined();
    expect([source.width, source.height]).toEqual([120, 80]);
    expect(convertToBlob).not.toHaveBeenCalled();
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
  });

  it('无 transferToImageBitmap 时回退 createImageBitmap，等待期间取消时立即 close 位图', async () => {
    vi.stubGlobal('ImageBitmap', class {});
    const created = fakeBitmap(64, 64);
    const abort = new AbortController();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        abort.abort();
        return created;
      }),
    );
    const canvas = {
      width: 64,
      height: 64,
      convertToBlob: vi.fn(() => Promise.resolve(new Blob([], { type: 'image/png' }))),
    } as unknown as OffscreenCanvas;

    await expect(canvasToTransferSource(canvas, true, abort.signal)).rejects.toThrow();
    expect(created.close).toHaveBeenCalledTimes(1);
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
  });

  it('不支持 ImageBitmap 或关闭 preferBitmap 时平滑回退 PNG Blob 并释放原画布', async () => {
    vi.stubGlobal('ImageBitmap', undefined);
    const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
    const canvas = {
      width: 32,
      height: 16,
      transferToImageBitmap: vi.fn(),
      convertToBlob: vi.fn(() => Promise.resolve(png)),
    } as unknown as OffscreenCanvas;

    const noSupport = await canvasToTransferSource(canvas, true);
    expect(noSupport.bitmap).toBeUndefined();
    expect(noSupport.file).toBe(png);
    expect([noSupport.width, noSupport.height]).toEqual([32, 16]);
    expect([canvas.width, canvas.height]).toEqual([0, 0]);

    vi.stubGlobal('ImageBitmap', class {});
    const canvas2 = {
      width: 40,
      height: 20,
      transferToImageBitmap: vi.fn(() => {
        throw new Error('transfer unsupported');
      }),
      convertToBlob: vi.fn(() => Promise.resolve(png)),
    } as unknown as OffscreenCanvas;
    const fallback = await canvasToTransferSource(canvas2, true);
    expect(fallback.file).toBe(png);
    expect([canvas2.width, canvas2.height]).toEqual([0, 0]);
  });

  it('processImage 直接消费 ImageBitmap（跳过 createImageBitmap），支持 SVG sized 与兜底缩放并自动 close', async () => {
    installMockCanvas();
    const decodeSpy = vi.fn(() => Promise.reject(new Error('should not decode')));
    vi.stubGlobal('createImageBitmap', decodeSpy);

    // SVG 光栅化（sized=true）：保持已光栅化尺寸，不二次缩放
    const svgBmp = fakeBitmap(12, 6, 0);
    const svgRes = await processImage({
      bitmap: svgBmp,
      options: { ...base, output: 'png', resize: 'long', size: 4, background: 'fill' },
      maxPixels: 50_000_000,
      rasterized: { format: 'svg', sized: true },
    });
    expect(decodeSpy).not.toHaveBeenCalled();
    expect(svgRes.sourceFormat).toBe('svg');
    expect([svgRes.width, svgRes.height]).toEqual([12, 6]);
    expect(svgRes.format).toBe('png');
    expect(svgRes.kept).toBe(false);
    expect(svgRes.notes.some((n) => n.code === 'alpha-filled')).toBe(true);
    const svgBytes = new Uint8Array(await svgRes.blob.arrayBuffer());
    expect([...svgBytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(svgBmp.close).toHaveBeenCalledTimes(1);

    // <img> 兜底解码（sized=false）：按 options 缩放并释放位图
    const heicBmp = fakeBitmap(16, 8, 255);
    const heicRes = await processImage({
      bitmap: heicBmp,
      options: { ...base, output: 'png', resize: 'width', size: 8 },
      maxPixels: 50_000_000,
      rasterized: { format: 'heic', sized: false },
    });
    expect(heicRes.sourceFormat).toBe('heic');
    expect([heicRes.width, heicRes.height]).toEqual([8, 4]);
    expect([heicRes.sourceWidth, heicRes.sourceHeight]).toEqual([16, 8]);
    expect(heicBmp.close).toHaveBeenCalledTimes(1);
  });

  it('processImage 在取消、空位图与编码失败时都在 finally 中 close ImageBitmap', async () => {
    installMockCanvas({ blobType: 'image/png' });

    const aborted = new AbortController();
    aborted.abort();
    const abortedBmp = fakeBitmap(8, 8);
    await expect(
      processImage({ bitmap: abortedBmp, options: base, maxPixels: 50_000_000 }, aborted.signal),
    ).rejects.toThrow();
    expect(abortedBmp.close).toHaveBeenCalledTimes(1);

    const emptyBmp = fakeBitmap(0, 0);
    const emptyErr = await processImage({
      bitmap: emptyBmp,
      options: base,
      maxPixels: 50_000_000,
    }).catch((e: unknown) => e);
    expect(emptyErr).toBeInstanceOf(ImageError);
    expect((emptyErr as ImageError).code).toBe('decode');
    expect(emptyBmp.close).toHaveBeenCalledTimes(1);

    // 请求 JPEG 但 mock convertToBlob 返回 image/png → UnsupportedEncodingError → ImageError('encode')
    const failEncodeBmp = fakeBitmap(8, 8);
    const encodeErr = await processImage({
      bitmap: failEncodeBmp,
      options: { ...base, output: 'jpeg' },
      maxPixels: 50_000_000,
    }).catch((e: unknown) => e);
    expect(encodeErr).toBeInstanceOf(ImageError);
    expect((encodeErr as ImageError).code).toBe('encode');
    expect(failEncodeBmp.close).toHaveBeenCalledTimes(1);
  });

  it('指定目标大小经 6 轮缩图仍超标时，末轮不再多缩一次，返回宽高与实际编码 Blob 完全一致', async () => {
    const encodedSizes: [number, number][] = [];
    const createdSizes: [number, number][] = [];
    class RecordingCanvas {
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        createdSizes.push([width, height]);
      }
      getContext() {
        return {
          imageSmoothingQuality: 'high',
          globalCompositeOperation: 'source-over',
          fillStyle: '#000000',
          drawImage() {},
          getImageData() {
            return { data: new Uint8ClampedArray([40, 120, 200, 255]) };
          },
          save() {},
          restore() {},
          fillRect() {},
        };
      }
      async convertToBlob(options?: { type?: string }): Promise<Blob> {
        if (this.width > 2 && this.height > 2) {
          encodedSizes.push([this.width, this.height]);
        }
        // 始终超标（50 KB > 10 KB），迫使循环跑满 round 0..5 共 6 轮
        return new Blob([new Uint8Array(50 * 1024)], { type: options?.type ?? 'image/jpeg' });
      }
    }
    vi.stubGlobal('OffscreenCanvas', RecordingCanvas);

    const bmp = fakeBitmap(6000, 4000);
    const res = await processImage({
      bitmap: bmp,
      options: { ...base, output: 'jpeg', targetBytes: 10 * 1024 },
      maxPixels: 50_000_000,
    });

    const lastEncoded = encodedSizes.at(-1);
    expect(lastEncoded).toEqual([188, 125]);
    expect([res.width, res.height]).toEqual(lastEncoded);
    expect(res.notes).toContainEqual({ code: 'target-missed', params: { size: 10 * 1024 } });
    expect(res.notes).toContainEqual({
      code: 'target-shrunk',
      params: { width: 188, height: 125 },
    });
    // 第 6 轮编码后立即退出，不再多渲染一次 94×63 的未编码画布
    expect(createdSizes.some(([w, h]) => w > 2 && (w < 188 || h < 125))).toBe(false);
    expect(bmp.close).toHaveBeenCalledTimes(1);
  });
});

describe('Word / Markdown / 图片转 PDF 零拷贝 result.blob 链路', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const sampleJpeg = bytes(
    [0xff, 0xd8, 0xff, 0xe0, 0, 16],
    'JFIF',
    [0, 1, 1, 0, 0, 1, 0, 1, 0, 0],
    [0xff, 0xc0, 0, 11, 8, 600 >> 8, 600 & 255, 800 >> 8, 800 & 255, 3, 1, 17, 0],
    [0xff, 0xd9],
  );

  it('imagesToPdf 直接产出零拷贝 PDF Blob，不读取 bytes 时不触发 PdfDocument.finish 字节拼接', async () => {
    const finishSpy = vi.spyOn(PdfDocument.prototype, 'finish');
    const file = new File([sampleJpeg as BlobPart], 'photo.jpg', { type: 'image/jpeg' });
    const out = await imagesToPdf([{ file, rotation: 0 }], {
      pageSize: 'fit',
      orientation: 'auto',
      margin: 'none',
      quality: 'auto',
    });
    expect(out.pages).toBe(1);
    expect(out.blob.type).toBe('application/pdf');
    expect(out.blob.size).toBeGreaterThan(0);
    expect(finishSpy).not.toHaveBeenCalled();

    // 显式读取惰性 bytes 时仍保持 100% 向后兼容且与 blob 内容完全一致
    const lazyBytes = out.bytes;
    expect(finishSpy).toHaveBeenCalledTimes(1);
    expect(new Uint8Array(await out.blob.arrayBuffer())).toEqual(lazyBytes);
  });

  it('useToPdfQueue 与 ImagesToPdfTool 直接复用 result.blob，不触发惰性 bytes 拷贝', () => {
    const queueSrc = readFileSync(
      new URL('../src/hooks/useToPdfQueue.ts', import.meta.url),
      'utf8',
    );
    const toolSrc = readFileSync(
      new URL('../src/ui/tools/ImagesToPdfTool.tsx', import.meta.url),
      'utf8',
    );
    expect(queueSrc).toContain('result.blob');
    expect(queueSrc).not.toMatch(/\bresult\.bytes\b/);
    expect(toolSrc).toContain('out.blob');
    expect(toolSrc).not.toMatch(/\bout\.bytes\b/);
  });
});
