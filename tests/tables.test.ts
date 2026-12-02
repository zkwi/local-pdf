import { describe, expect, it } from 'vitest';
import { detectTables } from '../src/core/layout/tables.ts';
import { hRule, span, vRule } from './helpers.ts';

/** 2 行 × 2 列的完整网格：x = 100/200/300，y = 100/130/160 */
function grid2x2() {
  return [
    hRule(100, 100, 300),
    hRule(130, 100, 300),
    hRule(160, 100, 300),
    vRule(100, 100, 160),
    vRule(200, 100, 160),
    vRule(300, 100, 160),
  ];
}

function cellSpan(text: string, x: number, y: number) {
  return span({ text, x, baseline: y, fontSize: 10, width: 40 });
}

describe('detectTables', () => {
  it('从框线还原出 2×2 网格并把文字放进对应单元格', () => {
    let order = 0;
    const spans = [
      cellSpan('A1', 110, 120),
      cellSpan('B1', 210, 120),
      cellSpan('A2', 110, 150),
      cellSpan('B2', 210, 150),
    ];
    const { tables, consumedSpanIds } = detectTables(grid2x2(), spans, 0, () => order++);

    expect(tables).toHaveLength(1);
    const table = tables[0];
    expect(table.rows).toBe(2);
    expect(table.cols).toBe(2);
    expect(table.cells).toHaveLength(4);
    expect(consumedSpanIds.size).toBe(4);

    const a1 = table.cells.find((c) => c.row === 0 && c.col === 0);
    const b2 = table.cells.find((c) => c.row === 1 && c.col === 1);
    expect(a1?.lines[0].text).toBe('A1');
    expect(b2?.lines[0].text).toBe('B2');
  });

  it('缺少中间竖线时识别为横向合并单元格', () => {
    let order = 0;
    // 第一行没有 x=200 的竖线 → A1 与 B1 合并成一个跨两列的单元格
    const segments = [
      hRule(100, 100, 300),
      hRule(130, 100, 300),
      hRule(160, 100, 300),
      vRule(100, 100, 160),
      vRule(200, 130, 160),
      vRule(300, 100, 160),
    ];
    const spans = [
      cellSpan('合并表头', 110, 120),
      cellSpan('A2', 110, 150),
      cellSpan('B2', 210, 150),
    ];
    const { tables } = detectTables(segments, spans, 0, () => order++);

    expect(tables).toHaveLength(1);
    const merged = tables[0].cells.find((c) => c.row === 0 && c.col === 0);
    expect(merged?.colSpan).toBe(2);
    expect(merged?.lines[0].text).toBe('合并表头');
  });

  it('缺少中间横线时识别为纵向合并单元格', () => {
    let order = 0;
    const segments = [
      hRule(100, 100, 300),
      hRule(130, 200, 300),
      hRule(160, 100, 300),
      vRule(100, 100, 160),
      vRule(200, 100, 160),
      vRule(300, 100, 160),
    ];
    const { tables } = detectTables(segments, [cellSpan('跨行', 110, 130)], 0, () => order++);
    const cell = tables[0].cells.find((c) => c.row === 0 && c.col === 0);
    expect(cell?.rowSpan).toBe(2);
  });

  it('只有孤立线段时不产出表格', () => {
    let order = 0;
    const { tables } = detectTables(
      [hRule(100, 100, 300), hRule(200, 100, 300)],
      [cellSpan('文字', 110, 150)],
      0,
      () => order++,
    );
    expect(tables).toHaveLength(0);
  });

  it('网格里没有任何文字时丢弃，避免把装饰线框当表格', () => {
    let order = 0;
    const { tables, consumedSpanIds } = detectTables(grid2x2(), [], 0, () => order++);
    expect(tables).toHaveLength(0);
    expect(consumedSpanIds.size).toBe(0);
  });

  it('框线完整度反映在置信度上', () => {
    let order = 0;
    const { tables } = detectTables(grid2x2(), [cellSpan('A1', 110, 120)], 0, () => order++);
    expect(tables[0].meta.confidence).toBeGreaterThan(0.9);
  });

  it('贴近列间共享框线的 span 只归属一个单元格，不重复落入相邻两格', () => {
    let order = 0;
    // 中间竖线在 x = 200；该 span 中心正好落在 x = 200（旧代码 ±1pt 外扩会进两格）
    const borderSpan = span({ text: '贴边值', x: 190, baseline: 120, fontSize: 10, width: 20 });
    const { tables } = detectTables(
      grid2x2(),
      [borderSpan, cellSpan('A2', 110, 150)],
      0,
      () => order++,
    );
    expect(tables).toHaveLength(1);
    const hits = tables[0].cells.filter((c) => c.lines.some((l) => l.text.includes('贴边值')));
    expect(hits).toHaveLength(1);
  });

  it('横向合并（colSpan）遇到已被上方 rowSpan 占用的格子即停止，不越界覆盖', () => {
    let order = 0;
    // 2 行 × 2 列：右列 (0,1) 跨两行（x=200..300 无 y=130 横线），
    // 第 1 行左列 (1,0) 右侧恰好也缺竖线（x=200 竖线只画到 y=130）
    const segments = [
      hRule(100, 100, 300),
      hRule(130, 100, 200),
      hRule(160, 100, 300),
      vRule(100, 100, 160),
      vRule(200, 100, 130),
      vRule(300, 100, 160),
    ];
    const spans = [
      cellSpan('左上', 110, 120),
      cellSpan('右跨行', 210, 135),
      cellSpan('左下', 110, 150),
    ];
    const { tables } = detectTables(segments, spans, 0, () => order++);
    expect(tables).toHaveLength(1);
    const rightMerged = tables[0].cells.find((c) => c.row === 0 && c.col === 1);
    const bottomLeft = tables[0].cells.find((c) => c.row === 1 && c.col === 0);
    expect(rightMerged?.rowSpan).toBe(2);
    expect(bottomLeft?.colSpan).toBe(1);
  });

  it('跨列单元格向下合并（rowSpan）遇到局部子列横线即停止，不穿透', () => {
    let order = 0;
    // 第 0 行无中间竖线 → (0,0) 为 colSpan=2；y=130 仅有右列局部横线 [200, 300]
    const segments = [
      hRule(100, 100, 300),
      hRule(130, 200, 300),
      hRule(160, 100, 300),
      vRule(100, 100, 160),
      vRule(200, 130, 160),
      vRule(300, 100, 160),
    ];
    const spans = [
      cellSpan('表头', 150, 120),
      cellSpan('左值', 110, 150),
      cellSpan('右值', 210, 150),
    ];
    const { tables } = detectTables(segments, spans, 0, () => order++);
    expect(tables).toHaveLength(1);
    const header = tables[0].cells.find((c) => c.row === 0 && c.col === 0);
    expect(header?.colSpan).toBe(2);
    expect(header?.rowSpan).toBe(1);
    expect(tables[0].cells.find((c) => c.row === 1 && c.col === 1)?.lines[0].text).toBe('右值');
  });
});

describe('detectTables：扫描图上找出来的线', () => {
  const raster = (s: ReturnType<typeof hRule>) => ({ ...s, source: 'raster' as const });

  it('只有一格的框（文本框、装饰框）不算表', () => {
    let order = 0;
    const box = [
      hRule(100, 100, 300),
      hRule(160, 100, 300),
      vRule(100, 100, 160),
      vRule(300, 100, 160),
    ];
    const { tables, consumedSpanIds } = detectTables(
      box,
      [cellSpan('框里的字', 110, 130)],
      0,
      () => order++,
    );
    expect(tables).toHaveLength(0);
    expect(consumedSpanIds.size).toBe(0);
  });

  it('图表的网格线和坐标轴：格子多、字少，不算表；矢量画的空表仍是表', () => {
    let order = 0;
    const grid = [
      hRule(100, 100, 400),
      hRule(130, 100, 400),
      hRule(160, 100, 400),
      hRule(190, 100, 400),
      vRule(100, 100, 190),
      vRule(200, 100, 190),
      vRule(300, 100, 190),
      vRule(400, 100, 190),
    ];
    const labels = [cellSpan('10%', 110, 120), cellSpan('5%', 110, 150)];
    expect(detectTables(grid.map(raster), labels, 0, () => order++).tables).toHaveLength(0);
    expect(detectTables(grid, labels, 0, () => order++).tables).toHaveLength(1);
  });

  it('扫描的表格：格子里大多有字，照常识别', () => {
    let order = 0;
    const spans = [
      cellSpan('A1', 110, 120),
      cellSpan('B1', 210, 120),
      cellSpan('A2', 110, 150),
      cellSpan('B2', 210, 150),
    ];
    const { tables } = detectTables(grid2x2().map(raster), spans, 0, () => order++);
    expect(tables).toHaveLength(1);
    expect(tables[0].rows).toBe(2);
  });
});
