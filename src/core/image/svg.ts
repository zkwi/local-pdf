import type { DrawPlan, Size } from './plan.ts';

/**
 * SVG 是矢量图，createImageBitmap 解不了（Chromium 直接报 "could not be decoded"），
 * 只能交给 <img> 画到画布上，所以这部分在主线程跑。
 * <img> 里的 SVG 不执行脚本、不加载外部资源，不会联网。
 */

/** 没写尺寸的 SVG 浏览器按 300×150 显示 */
const DEFAULT_SIZE: Size = { width: 300, height: 150 };

const UNIT_PX: Record<string, number> = {
  '': 1,
  px: 1,
  pt: 96 / 72,
  pc: 16,
  mm: 96 / 25.4,
  cm: 96 / 2.54,
  in: 96,
  em: 16,
  ex: 8,
};

/** "12cm" → CSS 像素；百分比和写错的值返回 null */
export function svgLength(value: string | undefined): number | null {
  if (value === undefined) return null;
  const match = /^\s*([0-9]*\.?[0-9]+(?:e[-+]?[0-9]+)?)\s*([a-z]*)\s*$/i.exec(value);
  if (match === null) return null;
  const unit = UNIT_PX[match[2].toLowerCase()];
  const number = Number(match[1]) * (unit ?? NaN);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function rootAttributes(text: string): Record<string, string> {
  const tag = /<svg\b([^>]*)>/i.exec(text.replace(/<!--[\s\S]*?-->/g, ''));
  const attributes: Record<string, string> = {};
  if (tag === null) return attributes;
  for (const m of tag[1].matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    attributes[m[1]] = m[3] ?? m[4] ?? '';
  }
  return attributes;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** 物理单位换算到像素后向上取整（留微小浮点容差），防止 OffscreenCanvas 截断小数导致 0.5px 裁边 */
function ceilPx(value: number): number {
  return Math.max(1, Math.ceil(value - 1e-6));
}

function parseViewBox(value: string | null | undefined): [number, number, number, number] | null {
  if (value === undefined || value === null) return null;
  const parts = value
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length !== 4 || !parts.every(Number.isFinite) || parts[2] <= 0 || parts[3] <= 0) {
    return null;
  }
  return [parts[0], parts[1], parts[2], parts[3]];
}

function viewBoxOf(value: string | undefined): Size | null {
  const parsed = parseViewBox(value);
  return parsed === null ? null : { width: parsed[2], height: parsed[3] };
}

/** 固有尺寸：width/height 属性优先，缺一个按 viewBox 的比例补，都没有用 viewBox，再没有用 300×150 */
export function svgIntrinsicSize(text: string): Size {
  const attributes = rootAttributes(text);
  const width = svgLength(attributes.width);
  const height = svgLength(attributes.height);
  const box = viewBoxOf(attributes.viewBox);
  if (width !== null && height !== null) return { width: ceilPx(width), height: ceilPx(height) };
  if (box !== null) {
    if (width !== null) {
      return { width: ceilPx(width), height: ceilPx((width * box.height) / box.width) };
    }
    if (height !== null) {
      return { width: ceilPx((height * box.width) / box.height), height: ceilPx(height) };
    }
    return { width: ceilPx(box.width), height: ceilPx(box.height) };
  }
  return {
    width: width !== null ? ceilPx(width) : DEFAULT_SIZE.width,
    height: height !== null ? ceilPx(height) : DEFAULT_SIZE.height,
  };
}

/**
 * 缺 xmlns 的 SVG 交给 <img> 会解码失败；在交给 DOMParser 前补到根节点 <svg> 上，
 * 确保整棵子树都落在 SVG 命名空间里，序列化时不会给子节点加多余的 xmlns=""。
 */
export function ensureSvgNamespace(text: string): string {
  const token = /<!--[\s\S]*?-->|<svg\b([^>]*)>/gi;
  let match: RegExpExecArray | null;
  while ((match = token.exec(text)) !== null) {
    if (match[0].startsWith('<!--')) continue;
    const attrs = match[1] ?? '';
    if (/\bxmlns\s*=/i.test(attrs)) return text;
    const at = match.index + 4;
    return `${text.slice(0, at)} xmlns="${SVG_NS}"${text.slice(at)}`;
  }
  return text;
}

export interface SvgViewport {
  readonly viewBox: string;
  readonly width: number;
  readonly height: number;
}

/**
 * 把 DrawPlan 的取景框换算成 SVG 的 viewBox 和输出宽高：
 * cover 裁切窄长图时只把被保留的那一块放进 viewBox，SVG 本身宽高始终等于 plan.dw × plan.dh，
 * 不会把整张 SVG 拉到突破 MAX_SIDE（16384）。
 */
export function planSvgViewport(
  existingViewBox: string | null | undefined,
  intrinsic: Size,
  plan: DrawPlan,
  preserveAspectRatio?: string | null,
): SvgViewport {
  const [vx, vy, vw, vh] = parseViewBox(existingViewBox) ?? [
    0,
    0,
    intrinsic.width,
    intrinsic.height,
  ];
  const width = Math.max(1, Math.round(plan.dw));
  const height = Math.max(1, Math.round(plan.dh));
  const cropped =
    plan.sx > 1e-6 ||
    plan.sy > 1e-6 ||
    plan.sw < intrinsic.width - 1e-6 ||
    plan.sh < intrinsic.height - 1e-6;
  if (!cropped) {
    return { viewBox: `${vx} ${vy} ${vw} ${vh}`, width, height };
  }
  const nonUniform = preserveAspectRatio?.trim().toLowerCase() === 'none';
  if (nonUniform) {
    const scaleX = intrinsic.width / vw;
    const scaleY = intrinsic.height / vh;
    return {
      viewBox: `${vx + plan.sx / scaleX} ${vy + plan.sy / scaleY} ${plan.sw / scaleX} ${plan.sh / scaleY}`,
      width,
      height,
    };
  }
  const scale = Math.min(intrinsic.width / vw, intrinsic.height / vh);
  const ox = (intrinsic.width - vw * scale) / 2;
  const oy = (intrinsic.height - vh * scale) / 2;
  return {
    viewBox: `${vx + (plan.sx - ox) / scale} ${vy + (plan.sy - oy) / scale} ${plan.sw / scale} ${plan.sh / scale}`,
    width,
    height,
  };
}

/**
 * 按 plan 把 SVG 画到画布上。plan 的源坐标以固有尺寸为单位；
 * 通过改写 viewBox 与 width/height 按最终显示尺寸矢量光栅化，放大清晰、cover 裁切也不超限。
 */
export async function renderSvg(
  file: Blob,
  plan: DrawPlan,
  intrinsic: Size,
  signal?: AbortSignal,
): Promise<OffscreenCanvas> {
  const text = ensureSvgNamespace(await file.text());
  signal?.throwIfAborted();
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('invalid svg');
  }
  const viewport = planSvgViewport(
    root.getAttribute('viewBox'),
    intrinsic,
    plan,
    root.getAttribute('preserveAspectRatio'),
  );
  root.setAttribute('viewBox', viewport.viewBox);
  root.setAttribute('width', String(viewport.width));
  root.setAttribute('height', String(viewport.height));
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }),
  );
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    signal?.throwIfAborted();
    const canvas = new OffscreenCanvas(plan.width, plan.height);
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('canvas 2d context unavailable');
    ctx.drawImage(img, plan.dx, plan.dy, plan.dw, plan.dh);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}
