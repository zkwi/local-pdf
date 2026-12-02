import { describe, expect, it } from 'vitest';
import { detectRowRuledTables } from '../src/core/layout/row-tables.ts';
import { hRule, line, span } from './helpers.ts';

const order = () => {
  let n = 0;
  return () => n++;
};

describe('detectRowRuledTables', () => {
  it('三线表：表头在第一条线上方，正文多行按行拆，三列对齐', () => {
    const segments = [hRule(100, 72, 400), hRule(118, 72, 400), hRule(170, 72, 400)];
    const spans = [
      // 表头（线上方）
      span({ text: '代码', x: 72, baseline: 95, width: 30 }),
      span({ text: '数量', x: 220, baseline: 95, width: 30 }),
      span({ text: '市值', x: 340, baseline: 95, width: 30 }),
      // 正文三行，数字右对齐
      span({ text: 'HWM', x: 72, baseline: 132, width: 40 }),
      span({ text: '269', x: 234, baseline: 132, width: 16 }),
      span({ text: '70,265.49', x: 330, baseline: 132, width: 50 }),
      span({ text: 'IHI', x: 72, baseline: 148, width: 24 }),
      span({ text: '1,184', x: 224, baseline: 148, width: 26 }),
      span({ text: '59,839.36', x: 330, baseline: 148, width: 50 }),
      span({ text: 'LMT', x: 72, baseline: 164, width: 30 }),
      span({ text: '72', x: 240, baseline: 164, width: 10 }),
      span({ text: '37,626.48', x: 330, baseline: 164, width: 50 }),
      // 表外的正文，不该被吃进去
      span({ text: '备注：以上数据仅供参考', x: 72, baseline: 220, width: 150 }),
    ];
    const consumed = new Set<string>();
    const tables = detectRowRuledTables(segments, spans, 0, order(), consumed);
    expect(tables).toHaveLength(1);
    const t = tables[0];
    expect(t.cols).toBe(3);
    expect(t.rows).toBe(4);
    expect(t.bordered).toBe(false);
    const cellText = (r: number, c: number) =>
      t.cells
        .find((x) => x.row === r && x.col === c)
        ?.lines.map((l) => l.text)
        .join('');
    expect(cellText(0, 0)).toBe('代码');
    expect(cellText(1, 2)).toBe('70,265.49');
    expect(cellText(3, 1)).toBe('72');
    expect(consumed.size).toBe(12);
    expect(t.meta.confidence).toBeGreaterThanOrEqual(0.6);
  });

  it('对账单：每行之间都有横线，换行的长名称合并成一个单元格', () => {
    const segments = [hRule(100, 72, 400), hRule(130, 72, 400), hRule(160, 72, 400)];
    const spans = [
      span({ text: 'SPG(INVESCO EXCHANGE TRADED', x: 72, baseline: 112, width: 140 }),
      span({ text: 'ETF)', x: 72, baseline: 124, width: 24 }),
      span({ text: '2,804', x: 250, baseline: 112, width: 26 }),
      span({ text: '329,554.12', x: 330, baseline: 112, width: 55 }),
      span({ text: 'TDG', x: 72, baseline: 148, width: 24 }),
      span({ text: '23', x: 258, baseline: 148, width: 10 }),
      span({ text: '27,556.07', x: 335, baseline: 148, width: 50 }),
    ];
    const tables = detectRowRuledTables(segments, spans, 0, order(), new Set());
    expect(tables).toHaveLength(1);
    expect(tables[0].rows).toBe(2);
    expect(tables[0].cols).toBe(3);
    const first = tables[0].cells.find((c) => c.row === 0 && c.col === 0);
    expect(first?.lines).toHaveLength(2);
  });

  it('两条线之间只是一段普通文字，不认成表', () => {
    const segments = [hRule(100, 72, 500), hRule(200, 72, 500)];
    const spans = [
      line('这是一段被两条分隔线夹着的普通正文，它没有列结构。', 72, 120, 400),
      line('第二行仍然是普通正文，宽度铺满整行。', 72, 136, 380),
      line('第三行。', 72, 152, 60),
    ];
    expect(detectRowRuledTables(segments, spans, 0, order(), new Set())).toHaveLength(0);
  });

  it('已经被有框线表格用掉的文字不再参与', () => {
    const segments = [hRule(100, 72, 400), hRule(120, 72, 400), hRule(140, 72, 400)];
    const spans = [
      span({ text: 'a', x: 72, baseline: 112, width: 10 }),
      span({ text: 'b', x: 200, baseline: 112, width: 10 }),
      span({ text: 'c', x: 72, baseline: 132, width: 10 }),
      span({ text: 'd', x: 200, baseline: 132, width: 10 }),
    ];
    const consumed = new Set(spans.map((s) => s.id));
    expect(detectRowRuledTables(segments, spans, 0, order(), consumed)).toHaveLength(0);
  });
});

describe('detectRowRuledTables · 只有两条线但隔得远', () => {
  const order = () => {
    let n = 0;
    return () => n++;
  };

  it('三列以上、每行都分格、单元格都窄的持仓表能认出来', () => {
    const segments = [hRule(91, 53, 789), hRule(439, 53, 789)];
    const spans: ReturnType<typeof span>[] = [];
    for (let r = 0; r < 12; r++) {
      const y = 110 + r * 26;
      spans.push(
        span({ text: `CODE${r}(Company ${r})`, x: 53, baseline: y, width: 120, fontSize: 8 }),
        span({ text: 'US', x: 340, baseline: y, width: 14, fontSize: 8 }),
        span({ text: 'USD', x: 420, baseline: y, width: 20, fontSize: 8 }),
        span({ text: String(100 + r), x: 560, baseline: y, width: 20, fontSize: 8 }),
        span({ text: `${(r + 1) * 1000}.00`, x: 740, baseline: y, width: 45, fontSize: 8 }),
      );
    }
    const tables = detectRowRuledTables(segments, spans, 0, order(), new Set());
    expect(tables).toHaveLength(1);
    expect(tables[0].rows).toBe(12);
    expect(tables[0].cols).toBe(5);
  });

  it('页眉线和页脚线之间的双栏正文不会被当成表', () => {
    const segments = [hRule(60, 53, 789), hRule(560, 53, 789)];
    const spans: ReturnType<typeof span>[] = [];
    for (let r = 0; r < 20; r++) {
      const y = 90 + r * 14;
      spans.push(
        line(`左栏第${r}行的正文内容比较长，占了整个栏宽。`, 53, y, 340, { fontSize: 10 }),
        line(`右栏第${r}行的正文内容同样比较长，也占满栏宽。`, 430, y, 340, { fontSize: 10 }),
      );
    }
    expect(detectRowRuledTables(segments, spans, 0, order(), new Set())).toHaveLength(0);
  });
});

describe('detectRowRuledTables：长度悬殊的横线不叠在一起', () => {
  it('页宽的标题线和侧栏图表的短网格线之间的正文不会被当成表', () => {
    const segments = [
      hRule(100, 50, 545),
      hRule(200, 380, 540),
      hRule(220, 380, 540),
      hRule(240, 380, 540),
    ];
    const spans = [
      line('行为金融学的一个重要假设是市场参与者会受到认知偏差的影响', 50, 130, 320),
      line('即市场参与者是非理性的。在这种假设下，股票价格不止由内在', 50, 144, 320),
      line('价值决定，很大程度上还受市场参与者的非理性因素影响。', 50, 158, 320),
      line('10%', 385, 210, 20),
      line('5%', 385, 230, 20),
    ];
    const tables = detectRowRuledTables(segments, spans, 0, order(), new Set());
    expect(tables).toHaveLength(0);
  });
});

describe('detectRowRuledTables：边界质量修复', () => {
  it('不吞掉三线表上方 26pt 内的单列表题', () => {
    const segments = [hRule(100, 72, 400), hRule(120, 72, 400), hRule(170, 72, 400)];
    const spans = [
      // 第一条线上方单列表题（距离 15pt < HEADER_REACH 26pt）
      span({ text: '表 1 业绩预测', x: 72, baseline: 85, width: 80 }),
      // 表头放在第一、二条线之间
      span({ text: '年份', x: 72, baseline: 112, width: 30 }),
      span({ text: '营收', x: 220, baseline: 112, width: 30 }),
      span({ text: '利润', x: 340, baseline: 112, width: 30 }),
      // 数据两行
      span({ text: '2025', x: 72, baseline: 138, width: 30 }),
      span({ text: '100', x: 220, baseline: 138, width: 25 }),
      span({ text: '20', x: 340, baseline: 138, width: 20 }),
      span({ text: '2026', x: 72, baseline: 156, width: 30 }),
      span({ text: '120', x: 220, baseline: 156, width: 25 }),
      span({ text: '25', x: 340, baseline: 156, width: 20 }),
    ];
    const consumed = new Set<string>();
    const tables = detectRowRuledTables(segments, spans, 0, order(), consumed);
    expect(tables).toHaveLength(1);
    expect(tables[0].rows).toBe(3);
    // 表题未被吞入表格，仍留给正文
    expect(consumed.has(spans[0].id)).toBe(false);
    const allCellText = tables[0].cells.flatMap((c) => c.lines.map((l) => l.text)).join(' ');
    expect(allCellText).not.toContain('表 1 业绩预测');
  });

  it('同格冲突的 run 合并进该格并计入 consumed，且列界单调不出现负列宽', () => {
    const segments = [hRule(100, 72, 420), hRule(120, 72, 420), hRule(360, 72, 420)];
    const spans: ReturnType<typeof span>[] = [
      // 表头决定三列：col0 [72, 155], col1 [200, 220], col2 [240, 265]
      span({ text: '较长的第一列表头名', x: 72, baseline: 112, width: 83 }),
      span({ text: '指标', x: 200, baseline: 112, width: 20 }),
      span({ text: '数值', x: 240, baseline: 112, width: 25 }),
    ];
    // 构造 12 行数据：
    // - r=0：同一列（col0）出现两个分隔的 run（[72, 96] 与 [120, 144] 均落入 col0），1 次冲突 < 10% 阈值
    // - r=11：最后一行 col0 文本极宽（x=72..265，与 col1/col2 区间交错），未夹紧时中点会倒置出负列宽
    for (let r = 0; r < 12; r++) {
      const y = 136 + r * 18;
      if (r === 0) {
        spans.push(
          span({ text: '主名', x: 72, baseline: y, width: 24 }),
          span({ text: '附注', x: 120, baseline: y, width: 24 }),
          span({ text: 'B0', x: 200, baseline: y, width: 20 }),
          span({ text: '100', x: 240, baseline: y, width: 25 }),
        );
      } else if (r === 11) {
        spans.push(
          span({ text: '跨列宽汇总说明文字一直延伸到最右列', x: 72, baseline: y, width: 193 }),
        );
      } else {
        spans.push(
          span({ text: `项${r}`, x: 72, baseline: y, width: 24 }),
          span({ text: `B${r}`, x: 200, baseline: y, width: 20 }),
          span({ text: String(r * 10), x: 240, baseline: y, width: 25 }),
        );
      }
    }
    const consumed = new Set<string>();
    const tables = detectRowRuledTables(segments, spans, 0, order(), consumed);
    expect(tables).toHaveLength(1);
    const t = tables[0];
    // 所有列宽严格为正，绝无负列宽
    expect(t.columnWidths.every((w) => w > 0)).toBe(true);
    // 冲突行（r=1，表头为 r=0）的两个 run 都被合并进 (1, 0) 且全部标记 consumed
    const conflictCell = t.cells.find((c) => c.row === 1 && c.col === 0);
    const conflictText = conflictCell?.lines.map((l) => l.text).join(' ') ?? '';
    expect(conflictText).toContain('主名');
    expect(conflictText).toContain('附注');
    const noteSpan = spans.find((s) => s.text === '附注')!;
    expect(consumed.has(noteSpan.id)).toBe(true);
  });
});
