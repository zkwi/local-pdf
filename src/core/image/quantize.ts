/**
 * 把 RGBA 像素减到不超过 maxColors 种颜色（类似 pngquant 的有损 PNG 压缩）。
 *
 * 1. 先把颜色按 RGB 各 5 位、不透明度 4 位分桶统计（完全透明的像素单独一桶），
 *    不透明的图最多 32768 桶，后面的聚类只在桶上做，和像素数无关；
 * 2. 中位切分：反复把加权误差最大的盒子沿方差最大的通道从加权中位数处切开；
 * 3. 在桶上做几轮 k-means 微调，颜色取桶内真实像素的均值，不会被桶的粗粒度拉偏；
 * 4. 映射回像素，可选 Floyd–Steinberg 抖动：只抖细腻的过渡处，渐变不出色带，
 *    平整色块和硬边缘不抖，不撒噪点（截图类 PNG 小一半以上）。
 *
 * 距离在预乘不透明度的空间里算：完全透明的像素颜色无所谓，半透明边缘按看到的样子比较。
 */

export interface QuantizeResult {
  /** 调色板，每项 RGBA 四个字节，未预乘 */
  readonly palette: Uint8Array;
  readonly count: number;
  /** 每个像素的调色板下标 */
  readonly indices: Uint8Array;
}

export interface QuantizeOptions {
  /** 抖动强度 0～1，0 表示不抖动 */
  readonly dither: number;
}

/** 一次分桶统计的结果，供按目标大小连续试多档颜色数时复用，避免重复扫描像素 */
export interface QuantizeInput {
  readonly data: Uint8Array | Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  readonly bucketIndex: Int32Array;
  readonly weight: Float64Array;
  readonly mean: Float64Array;
  readonly used: number;
  readonly transparent: number;
  readonly opaqueOrder: readonly number[];
  readonly semiOrder: readonly number[];
}

const BUCKETS = (1 << 19) + 1;
/** 通道权重：人眼对绿最敏感、蓝最不敏感；不透明度错了边缘会发毛，给高一点 */
const WR = 0.9;
const WG = 1.2;
const WB = 0.6;
const WA = 1.4;

/**
 * 颜色分桶：RGB 各 5 位，不透明度把 0 和 255 单独隔离（1～254 占 0～14 档，255 独占 15 档），
 * 避免半透明抗锯齿边缘和实色不透明区混桶后把不透明像素染成半透明。
 */
function bucketOf(r: number, g: number, b: number, a: number): number {
  if (a === 0) return 0;
  const ab = a === 255 ? 15 : (a * 15) >> 8;
  return 1 + (((r >> 3) << 14) | ((g >> 3) << 9) | ((b >> 3) << 4) | ab);
}

interface Box {
  /** 在 order 里的区间 [start, end) */
  readonly start: number;
  readonly end: number;
  readonly error: number;
  readonly channel: number;
  /** 纯不透明（a=255）桶盒子，切分与微调都不和半透明桶混合 */
  readonly opaque: boolean;
}

/** 单遍扫描像素完成分桶与预乘颜色均值统计，供 quantizePrepared 复用 */
export function prepareQuantize(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): QuantizeInput {
  const pixels = width * height;
  const bucketIndex = new Int32Array(BUCKETS).fill(-1);
  let capacity = Math.min(4096, Math.max(64, pixels));
  let weight = new Float64Array(capacity);
  let sum = new Float64Array(capacity * 4);
  let used = 0;

  for (let p = 0, i = 0; p < pixels; p++, i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    const key = bucketOf(r, g, b, a);
    let idx = bucketIndex[key];
    if (idx < 0) {
      idx = used++;
      if (idx >= capacity) {
        capacity *= 2;
        const nextWeight = new Float64Array(capacity);
        nextWeight.set(weight);
        weight = nextWeight;
        const nextSum = new Float64Array(capacity * 4);
        nextSum.set(sum);
        sum = nextSum;
      }
      bucketIndex[key] = idx;
    }
    weight[idx]++;
    const o = idx * 4;
    if (a === 255) {
      sum[o] += r;
      sum[o + 1] += g;
      sum[o + 2] += b;
      sum[o + 3] += 255;
    } else if (a > 0) {
      const k = a / 255;
      sum[o] += r * k;
      sum[o + 1] += g * k;
      sum[o + 2] += b * k;
      sum[o + 3] += a;
    }
  }

  const trimmedWeight = weight.subarray(0, used);
  const mean = new Float64Array(used * 4);
  for (let j = 0; j < used * 4; j++) mean[j] = sum[j] / trimmedWeight[j >> 2];

  const transparent = bucketIndex[0];
  const opaqueOrder: number[] = [];
  const semiOrder: number[] = [];
  for (let j = 0; j < used; j++) {
    if (j === transparent) continue;
    if (sum[j * 4 + 3] === trimmedWeight[j] * 255) opaqueOrder.push(j);
    else semiOrder.push(j);
  }

  return {
    data,
    width,
    height,
    bucketIndex,
    weight: trimmedWeight,
    mean,
    used,
    transparent,
    opaqueOrder,
    semiOrder,
  };
}

export function quantize(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  maxColors: number,
  options: QuantizeOptions,
): QuantizeResult {
  return quantizePrepared(prepareQuantize(data, width, height), maxColors, options);
}

export function quantizePrepared(
  prepared: QuantizeInput,
  maxColors: number,
  options: QuantizeOptions,
): QuantizeResult {
  const { data, width, height, bucketIndex, weight, mean, used, transparent } = prepared;
  const pixels = width * height;
  const opaqueLen = prepared.opaqueOrder.length;
  const semiLen = prepared.semiOrder.length;
  // order 前半段放不透明桶、后半段放半透明桶，保证各自聚类互不污染
  const order = [...prepared.opaqueOrder, ...prepared.semiOrder];
  const budget = Math.max(1, maxColors - (transparent >= 0 ? 1 : 0));

  const boxes =
    order.length === 0 ? [] : medianCut(order, opaqueLen, semiLen, mean, weight, budget);
  // 不透明调色板项排在前面，映射 a=255 像素时只在 [0, opaqueCount) 里找
  boxes.sort((a, b) => (a.opaque === b.opaque ? 0 : a.opaque ? -1 : 1));
  const opaqueCount = boxes.filter((box) => box.opaque).length;
  let centers: Float64Array = new Float64Array(boxes.length * 4);
  for (let c = 0; c < boxes.length; c++) {
    boxMean(order, boxes[c], mean, weight, centers, c * 4);
  }
  const iterations = used * boxes.length > 40_000_000 ? 1 : 3;
  centers = refine(
    order,
    opaqueLen,
    semiLen,
    mean,
    weight,
    centers,
    boxes.length,
    opaqueCount,
    iterations,
  );

  const centerCount = boxes.length;
  const count = centerCount + (transparent >= 0 ? 1 : 0);
  const palette = new Uint8Array(count * 4);
  // 预乘颜色 → 未预乘的调色板
  const pre = new Float64Array(count * 4);
  for (let c = 0; c < centerCount; c++) {
    const o = c * 4;
    const r = centers[o];
    const g = centers[o + 1];
    const b = centers[o + 2];
    const a = c < opaqueCount ? 255 : centers[o + 3];
    pre[o] = r;
    pre[o + 1] = g;
    pre[o + 2] = b;
    pre[o + 3] = a;
    const alpha = Math.max(1, Math.round(a));
    const k = 255 / alpha;
    palette[o] = clampByte(r * k);
    palette[o + 1] = clampByte(g * k);
    palette[o + 2] = clampByte(b * k);
    palette[o + 3] = c < opaqueCount ? 255 : clampByte(a);
  }
  const transparentIndex = transparent >= 0 ? centerCount : -1;
  const opaqueEnd = opaqueCount > 0 ? opaqueCount : centerCount;

  const indices = new Uint8Array(pixels);
  const nearest = (r: number, g: number, b: number, a: number, limit: number): number => {
    let best = 0;
    let bestDistance = Infinity;
    for (let c = 0; c < limit; c++) {
      const o = c * 4;
      const dr = pre[o] - r;
      const dg = pre[o + 1] - g;
      const db = pre[o + 2] - b;
      const da = pre[o + 3] - a;
      const d = WR * dr * dr + WG * dg * dg + WB * db * db + WA * da * da;
      if (d < bestDistance) {
        bestDistance = d;
        best = c;
      }
    }
    return best;
  };

  /** 按桶取颜色：桶的代表色（桶内像素均值）最近的那个，一大片同色的地方整片取同一个颜色 */
  const ofBucket = new Int16Array(BUCKETS).fill(-1);
  const sourceIndex = (i: number): number => {
    const a = data[i + 3];
    const key = bucketOf(data[i], data[i + 1], data[i + 2], a);
    let c = ofBucket[key];
    if (c < 0) {
      const idx = bucketIndex[key];
      c = nearest(
        mean[idx * 4],
        mean[idx * 4 + 1],
        mean[idx * 4 + 2],
        mean[idx * 4 + 3],
        a === 255 ? opaqueEnd : centerCount,
      );
      ofBucket[key] = c;
    }
    return c;
  };

  if (options.dither <= 0) {
    for (let p = 0, i = 0; p < pixels; p++, i += 4) {
      indices[p] = data[i + 3] === 0 && transparentIndex >= 0 ? transparentIndex : sourceIndex(i);
    }
    return { palette, count, indices };
  }

  // Floyd–Steinberg：误差在未预乘的 RGBA 上扩散；完全透明和实色不透明的 alpha 保持严格不变，
  // 半透明过渡区同步扩散 alpha 误差，消除透明阴影色带。
  const strength = Math.min(1, options.dither);
  const ofDithered = new Int16Array(BUCKETS).fill(-1);
  const row = width * 4;
  let current = new Float32Array((width + 2) * 4);
  let next = new Float32Array((width + 2) * 4);
  // 和下边像素的差：这一行算好，下一行当「和上边的差」用，每对相邻像素只比一次
  let above = new Uint8Array(width);
  let below = new Uint8Array(width);
  for (let y = 0; y < height; y++) {
    next.fill(0);
    let left = 0;
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const i = p * 4;
      const right = x + 1 < width ? channelDiff(data, i, i + 4) : 0;
      below[x] = y + 1 < height ? channelDiff(data, i, i + row) : 0;
      const contrast = Math.max(left, right, above[x], below[x]);
      left = right;
      const srcA = data[i + 3];
      if (srcA === 0 && transparentIndex >= 0) {
        indices[p] = transparentIndex;
        continue;
      }
      // 只在细腻的过渡处（照片、渐变、宽幅慢渐变）抖动。纯平色块不抖，反差很大的硬边缘也不抖；
      // 宽幅慢渐变相邻像素可能相等（contrast === 0），通过较宽步长的单调探测放行抖动。
      if (
        contrast > EDGE ||
        (contrast === 0 && !isSlowGradient(data, x, y, width, height, i, row))
      ) {
        indices[p] = sourceIndex(i);
        continue;
      }
      const e = (x + 1) * 4;
      const r = clampByte(data[i] + current[e]);
      const g = clampByte(data[i + 1] + current[e + 1]);
      const b = clampByte(data[i + 2] + current[e + 2]);
      // 原本完全不透明（a=255）的像素不接受 alpha 误差，确保实色区永不被染成半透明
      const a = srcA === 255 ? 255 : clampByte(srcA + current[e + 3]);
      let c: number;
      if (a === 0 && transparentIndex >= 0) {
        c = transparentIndex;
      } else {
        const key = bucketOf(r, g, b, a);
        c = ofDithered[key];
        if (c < 0) {
          const k = a / 255;
          c = nearest(r * k, g * k, b * k, a, a === 255 ? opaqueEnd : centerCount);
          ofDithered[key] = c;
        }
      }
      indices[p] = c;
      const o = c * 4;
      const ea = srcA === 255 ? 0 : (a - (c === transparentIndex ? 0 : palette[o + 3])) * strength;
      const k = c === transparentIndex ? 0 : (strength * a) / 255;
      const er = (r - palette[o]) * k;
      const eg = (g - palette[o + 1]) * k;
      const eb = (b - palette[o + 2]) * k;
      if (er === 0 && eg === 0 && eb === 0 && ea === 0) continue;
      current[e + 4] += (er * 7) / 16;
      current[e + 5] += (eg * 7) / 16;
      current[e + 6] += (eb * 7) / 16;
      current[e + 7] += (ea * 7) / 16;
      next[e - 4] += (er * 3) / 16;
      next[e - 3] += (eg * 3) / 16;
      next[e - 2] += (eb * 3) / 16;
      next[e - 1] += (ea * 3) / 16;
      next[e] += (er * 5) / 16;
      next[e + 1] += (eg * 5) / 16;
      next[e + 2] += (eb * 5) / 16;
      next[e + 3] += (ea * 5) / 16;
      next[e + 4] += er / 16;
      next[e + 5] += eg / 16;
      next[e + 6] += eb / 16;
      next[e + 7] += ea / 16;
    }
    [current, next] = [next, current];
    [above, below] = [below, above];
  }
  return { palette, count, indices };
}

/** 相邻像素的通道差超过这个就算硬边缘，不抖动 */
const EDGE = 48;
/** 慢渐变探测步长（像素）：覆盖每 16px 仅变 1 级的超宽平滑渐变，同时不误伤纯平色块 */
const GRADIENT_STEP = 16;

/** 三点间单调平缓变化：两段差值都在 [1, EDGE] 且总跨度大于任一段，排除纯平色块边和条纹 */
function isSmoothRun(
  data: Uint8Array | Uint8ClampedArray,
  a: number,
  b: number,
  c: number,
): boolean {
  const d1 = channelDiff(data, a, b);
  if (d1 === 0 || d1 > EDGE) return false;
  const d2 = channelDiff(data, b, c);
  if (d2 === 0 || d2 > EDGE) return false;
  return channelDiff(data, a, c) > Math.max(d1, d2);
}

/** 局部相邻像素相等时，检测是否落在宽幅慢渐变（RGB 或 Alpha）的台阶上 */
function isSlowGradient(
  data: Uint8Array | Uint8ClampedArray,
  x: number,
  y: number,
  width: number,
  height: number,
  i: number,
  row: number,
): boolean {
  const stepX = GRADIENT_STEP * 4;
  if (x >= GRADIENT_STEP && x + GRADIENT_STEP < width) {
    if (isSmoothRun(data, i - stepX, i, i + stepX)) return true;
  } else if (x + GRADIENT_STEP * 2 < width) {
    if (isSmoothRun(data, i, i + stepX, i + stepX * 2)) return true;
  } else if (x >= GRADIENT_STEP * 2) {
    if (isSmoothRun(data, i - stepX * 2, i - stepX, i)) return true;
  }
  const stepY = GRADIENT_STEP * row;
  if (y >= GRADIENT_STEP && y + GRADIENT_STEP < height) {
    if (isSmoothRun(data, i - stepY, i, i + stepY)) return true;
  } else if (y + GRADIENT_STEP * 2 < height) {
    if (isSmoothRun(data, i, i + stepY, i + stepY * 2)) return true;
  } else if (y >= GRADIENT_STEP * 2) {
    if (isSmoothRun(data, i - stepY * 2, i - stepY, i)) return true;
  }
  return false;
}

/** 两个像素四个通道里差得最多的那个 */
function channelDiff(data: Uint8Array | Uint8ClampedArray, i: number, j: number): number {
  return Math.max(
    Math.abs(data[i] - data[j]),
    Math.abs(data[i + 1] - data[j + 1]),
    Math.abs(data[i + 2] - data[j + 2]),
    Math.abs(data[i + 3] - data[j + 3]),
  );
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

const CHANNEL_WEIGHT = [WR, WG, WB, WA];

/** 盒子的加权平方误差和方差最大的通道 */
function describe(
  order: number[],
  start: number,
  end: number,
  mean: Float64Array,
  weight: Float64Array,
  opaque: boolean,
): Box {
  let w = 0;
  const s = [0, 0, 0, 0];
  const s2 = [0, 0, 0, 0];
  for (let k = start; k < end; k++) {
    const j = order[k];
    const wj = weight[j];
    w += wj;
    for (let ch = 0; ch < 4; ch++) {
      const v = mean[j * 4 + ch];
      s[ch] += wj * v;
      s2[ch] += wj * v * v;
    }
  }
  let error = 0;
  let channel = 0;
  let widest = -1;
  for (let ch = 0; ch < 4; ch++) {
    const variance = Math.max(0, s2[ch] - (s[ch] * s[ch]) / w) * CHANNEL_WEIGHT[ch];
    error += variance;
    if (variance > widest) {
      widest = variance;
      channel = ch;
    }
  }
  // 只有一个桶的盒子切不开
  return { start, end, error: end - start > 1 ? error : 0, channel, opaque };
}

function medianCut(
  order: number[],
  opaqueLen: number,
  semiLen: number,
  mean: Float64Array,
  weight: Float64Array,
  maxBoxes: number,
): Box[] {
  const boxes: Box[] =
    opaqueLen > 0 && semiLen > 0 && maxBoxes >= 2
      ? [
          describe(order, 0, opaqueLen, mean, weight, true),
          describe(order, opaqueLen, opaqueLen + semiLen, mean, weight, false),
        ]
      : [describe(order, 0, order.length, mean, weight, semiLen === 0)];
  while (boxes.length < maxBoxes) {
    let pick = -1;
    for (let b = 0; b < boxes.length; b++) {
      if (boxes[b].error > 0 && (pick < 0 || boxes[b].error > boxes[pick].error)) pick = b;
    }
    if (pick < 0) break;
    const box = boxes[pick];
    const ch = box.channel;
    const slice = order
      .slice(box.start, box.end)
      .sort((x, y) => mean[x * 4 + ch] - mean[y * 4 + ch]);
    for (let k = 0; k < slice.length; k++) order[box.start + k] = slice[k];
    let total = 0;
    for (const j of slice) total += weight[j];
    let acc = 0;
    let split = box.start + 1;
    for (let k = box.start; k < box.end - 1; k++) {
      acc += weight[order[k]];
      split = k + 1;
      if (acc >= total / 2) break;
    }
    boxes.splice(
      pick,
      1,
      describe(order, box.start, split, mean, weight, box.opaque),
      describe(order, split, box.end, mean, weight, box.opaque),
    );
  }
  return boxes;
}

function boxMean(
  order: number[],
  box: Box,
  mean: Float64Array,
  weight: Float64Array,
  out: Float64Array,
  offset: number,
): void {
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  let s3 = 0;
  let w = 0;
  for (let k = box.start; k < box.end; k++) {
    const j = order[k];
    const wj = weight[j];
    const o = j * 4;
    w += wj;
    s0 += wj * mean[o];
    s1 += wj * mean[o + 1];
    s2 += wj * mean[o + 2];
    s3 += wj * mean[o + 3];
  }
  out[offset] = s0 / w;
  out[offset + 1] = s1 / w;
  out[offset + 2] = s2 / w;
  out[offset + 3] = box.opaque ? 255 : s3 / w;
}

/** 在桶上做 k-means：不透明桶和半透明桶只在各自中心集合内微调；空了的中心保留原值 */
function refine(
  order: number[],
  opaqueLen: number,
  semiLen: number,
  mean: Float64Array,
  weight: Float64Array,
  centers: Float64Array,
  k: number,
  opaqueCount: number,
  iterations: number,
): Float64Array {
  if (k <= 1 || iterations <= 0) return centers;
  let current = centers;
  const split = opaqueLen > 0 && semiLen > 0 && opaqueCount > 0 && opaqueCount < k;
  const assignRange = (
    from: number,
    to: number,
    cStart: number,
    cEnd: number,
    s: Float64Array,
    w: Float64Array,
  ): void => {
    for (let oi = from; oi < to; oi++) {
      const j = order[oi];
      const o = j * 4;
      const r = mean[o];
      const g = mean[o + 1];
      const b = mean[o + 2];
      const a = mean[o + 3];
      let best = cStart;
      let bestDistance = Infinity;
      for (let c = cStart; c < cEnd; c++) {
        const co = c * 4;
        const dr = current[co] - r;
        const dg = current[co + 1] - g;
        const db = current[co + 2] - b;
        const da = current[co + 3] - a;
        const d = WR * dr * dr + WG * dg * dg + WB * db * db + WA * da * da;
        if (d < bestDistance) {
          bestDistance = d;
          best = c;
        }
      }
      const wj = weight[j];
      const bo = best * 4;
      w[best] += wj;
      s[bo] += wj * r;
      s[bo + 1] += wj * g;
      s[bo + 2] += wj * b;
      s[bo + 3] += wj * a;
    }
  };
  for (let it = 0; it < iterations; it++) {
    const s = new Float64Array(k * 4);
    const w = new Float64Array(k);
    if (split) {
      assignRange(0, opaqueLen, 0, opaqueCount, s, w);
      assignRange(opaqueLen, opaqueLen + semiLen, opaqueCount, k, s, w);
    } else {
      assignRange(0, order.length, 0, k, s, w);
    }
    const next = new Float64Array(k * 4);
    for (let c = 0; c < k; c++) {
      const co = c * 4;
      if (w[c] > 0) {
        next[co] = s[co] / w[c];
        next[co + 1] = s[co + 1] / w[c];
        next[co + 2] = s[co + 2] / w[c];
        next[co + 3] = c < opaqueCount ? 255 : s[co + 3] / w[c];
      } else {
        next[co] = current[co];
        next[co + 1] = current[co + 1];
        next[co + 2] = current[co + 2];
        next[co + 3] = current[co + 3];
      }
    }
    current = next;
  }
  return current;
}
