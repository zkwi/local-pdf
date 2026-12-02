import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS } from '../src/core/contracts/options.ts';
import type { PrimitiveDocument } from '../src/core/contracts/primitives.ts';
import type {
  SemanticBlock,
  SemanticDocument,
  SemanticRun,
  SemanticTableCell,
} from '../src/core/contracts/semantic.ts';
import { writeDocx } from '../src/core/docx/writer.ts';
import { analyzeDocument } from '../src/core/layout/analyze.ts';
import { buildSemanticDocument } from '../src/core/semantic/build.ts';
import { line } from './helpers.ts';

const run = (text: string, extra: Partial<SemanticRun> = {}): SemanticRun => ({
  text,
  bold: false,
  italic: false,
  fontSize: 10.5,
  ...extra,
});

const para = (
  runs: SemanticRun[],
  extra: Partial<Extract<SemanticBlock, { kind: 'paragraph' }>> = {},
): Extract<SemanticBlock, { kind: 'paragraph' }> => ({
  kind: 'paragraph',
  runs,
  alignment: 'left',
  firstLineIndentPt: 0,
  spaceBeforePt: 0,
  spaceAfterPt: 0,
  lineSpacing: 1.15,
  sourceElementIds: [],
  ...extra,
});

const cell = (text: string, rowSpan = 1, colSpan = 1): SemanticTableCell => ({
  rowSpan,
  colSpan,
  blocks: [para([run(text)])],
});

const makeDoc = (
  blocks: SemanticBlock[],
  pageWidthPt = 595,
  margins = { top: 72, right: 72, bottom: 72, left: 72 },
): SemanticDocument => ({
  metadata: { pageCount: 1, sourceFileName: 'test.pdf' },
  defaultFontSizePt: 10.5,
  warnings: [],
  sections: [
    {
      pageWidthPt,
      pageHeightPt: 842,
      margins,
      header: [],
      footer: [],
      blocks,
    },
  ],
});

async function unpackDocx(doc: SemanticDocument): Promise<{
  documentXml: string;
  numberingXml: string;
}> {
  const blob = await writeDocx(doc);
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const dec = new TextDecoder();
  return {
    documentXml: dec.decode(files['word/document.xml']),
    numberingXml: files['word/numbering.xml'] ? dec.decode(files['word/numbering.xml']) : '',
  };
}

describe('writeDocx', () => {
  it('表格各列写入真实 <w:tcW> 宽度，且正确处理 rowSpan/colSpan 列偏移', async () => {
    // 50pt = 1000 twip, 300pt = 6000 twip（总宽 350pt < 版心 451pt，不缩放）
    const { documentXml } = await unpackDocx(
      makeDoc([
        {
          kind: 'table',
          columnWidthsPt: [50, 300],
          bordered: true,
          sourceElementIds: [],
          rows: [
            { cells: [cell('合并表头', 1, 2)] },
            { cells: [cell('左列跨行', 2, 1), cell('右1')] },
            { cells: [cell('右2')] },
          ],
        },
      ]),
    );

    const tcWidths = [...documentXml.matchAll(/<w:tcW\b[^>]*\bw:w="(\d+)"[^>]*\/>/g)].map((m) =>
      Number(m[1]),
    );
    // Row0: colSpan=2 -> 1000 + 6000 = 7000
    // Row1: col0=1000 (rowSpan=2), col1=6000
    // Row2: col0 被占用跳过，真实列为 col1 -> 6000
    expect(tcWidths).toEqual([7000, 1000, 6000, 6000]);
  });

  it('表格总宽超过版心时等比缩放列宽', async () => {
    // 版心宽 = 595 - 72 - 72 = 451pt；原始列宽 [300, 300] = 600pt > 451pt
    const { documentXml } = await unpackDocx(
      makeDoc([
        {
          kind: 'table',
          columnWidthsPt: [300, 300],
          bordered: true,
          sourceElementIds: [],
          rows: [{ cells: [cell('A'), cell('B')] }],
        },
      ]),
    );
    const tcWidths = [...documentXml.matchAll(/<w:tcW\b[^>]*\bw:w="(\d+)"[^>]*\/>/g)].map((m) =>
      Number(m[1]),
    );
    expect(tcWidths).toHaveLength(2);
    expect(tcWidths[0]).toBe(tcWidths[1]);
    // 451pt * 20 = 9020 twip，两列各约 4510 twip
    expect(tcWidths[0] + tcWidths[1]).toBeLessThanOrEqual(451 * 20 + 2);
    expect(tcWidths[0]).toBeGreaterThan(4400);
  });

  it('多段独立有序列表使用不同 numId 重置序号，跨分页的同一列表保持同一 numId', async () => {
    const ordered = (text: string): SemanticBlock => ({
      kind: 'list-item',
      ordered: true,
      level: 0,
      runs: [run(text)],
      sourceElementIds: [],
    });
    const { documentXml, numberingXml } = await unpackDocx(
      makeDoc([
        ordered('第一段项一'),
        { kind: 'page-break' },
        ordered('第一段跨页项二'),
        para([run('分隔段落')]),
        ordered('第二段重启项一'),
      ]),
    );

    const numIds = [...documentXml.matchAll(/<w:numId w:val="(\d+)"\/>/g)].map((m) => Number(m[1]));
    expect(numIds).toHaveLength(3);
    expect(numIds[0]).toBe(numIds[1]);
    expect(numIds[2]).not.toBe(numIds[0]);
    expect(numberingXml).toContain(`<w:num w:numId="${numIds[2]}">`);
    expect(numberingXml).toContain('<w:startOverride w:val="1"/>');
  });

  it('有序列表内嵌套更深层级无序子项不重置外层编号，同级无序项仍会切分重启', async () => {
    const item = (text: string, ordered: boolean, level: number): SemanticBlock => ({
      kind: 'list-item',
      ordered,
      level,
      runs: [run(text)],
      sourceElementIds: [],
    });
    const { documentXml } = await unpackDocx(
      makeDoc([
        item('A', true, 0),
        item('sub', false, 1),
        item('B', true, 0),
        item('same-level bullet', false, 0),
        item('C', true, 0),
      ]),
    );

    const numIds = [...documentXml.matchAll(/<w:numId w:val="(\d+)"\/>/g)].map((m) => Number(m[1]));
    expect(numIds).toHaveLength(5);
    // 1. A 与 2. B 共用同一有序 numId，中间嵌套的 • sub 为无序 numId
    expect(numIds[0]).toBe(numIds[2]);
    expect(numIds[1]).not.toBe(numIds[0]);
    // 同级无序项（level 0）打断外层有序列表，后续 1. C 使用新 numId
    expect(numIds[3]).toBe(numIds[1]);
    expect(numIds[4]).not.toBe(numIds[0]);
    expect(numIds[4]).not.toBe(numIds[1]);
  });

  it('段内行距按字符加权中位字号计算且不小于最大字号，避免段首上标裁切正文', async () => {
    const { documentXml } = await unpackDocx(
      makeDoc([
        // 段首 6pt 上标 + 12pt 长正文，exact 1.4 倍应基于 12pt（336 twip）而非 6pt（168 twip）
        para(
          [
            run('1', { fontSize: 6 }),
            run('这是一段十二磅的正文内容用于验证行距', { fontSize: 12 }),
          ],
          {
            lineSpacing: 1.4,
            lineRule: 'exact',
          },
        ),
        // 正文 10pt + 行内 18pt 大字，line 至少不小于 18pt（360 twip）
        para([run('普通正文十磅', { fontSize: 10 }), run('大', { fontSize: 18 })], {
          lineSpacing: 1.2,
          lineRule: 'exact',
        }),
      ]),
    );
    const lines = [...documentXml.matchAll(/<w:spacing[^>]*w:line="(\d+)"/g)].map((m) =>
      Number(m[1]),
    );
    expect(lines[0]).toBe(Math.round(12 * 1.4 * 20));
    expect(lines[1]).toBe(Math.round(18 * 20));
  });

  it('标题保留居中对齐并设置 keepNext 防止孤行', async () => {
    // 端到端：从版面分析到 DOCX，确认居中标题对齐完整透传
    const primitive: PrimitiveDocument = {
      metadata: { pageCount: 1, sourceFileName: 'title.pdf' },
      pages: [
        {
          index: 0,
          width: 595,
          height: 842,
          rotation: 0,
          ocrApplied: false,
          images: [],
          segments: [],
          links: [],
          textHealth: {
            charCount: 80,
            printableRatio: 1,
            replacementRatio: 0,
            imageCoverage: 0,
            textCoverage: 0.2,
            suspicious: false,
            hiddenText: false,
          },
          spans: [
            // 正文左右跨度 72..472（中点 272），大标题居中于 212..332
            line('年度总结报告', 212, 100, 120, { fontSize: 18, bold: true }),
            line('这是第一行正文内容这是第一行正文内容这是第一行正文内容', 72, 140, 400),
            line('这是第二行正文内容这是第二行正文内容这是第二行正文内容', 72, 156, 400),
          ],
        },
      ],
    };
    const layout = analyzeDocument(primitive, new Map(), DEFAULT_OPTIONS);
    const heading = layout.pages[0].blocks.find((b) => b.kind === 'heading');
    expect(heading?.kind === 'heading' ? heading.alignment : undefined).toBe('center');

    const semantic = buildSemanticDocument(layout, primitive.metadata, DEFAULT_OPTIONS);
    const { documentXml } = await unpackDocx(semantic);
    expect(documentXml).toContain('<w:pStyle w:val="Heading1"/>');
    expect(documentXml).toContain('<w:keepNext/>');
    expect(documentXml).toContain('<w:jc w:val="center"/>');
  });
});
