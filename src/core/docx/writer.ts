import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  PageBreak,
  PageNumber,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { ISectionOptions, ParagraphChild } from 'docx';
import type {
  SemanticBlock,
  SemanticDocument,
  SemanticHeading,
  SemanticListItem,
  SemanticParagraph,
  SemanticRun,
  SemanticTable,
} from '../contracts/semantic.ts';
import { sanitizeText } from '../util/sanitize.ts';
import { ptToHalfPoint, ptToPx96, ptToTwip } from '../geometry/units.ts';
import { cleanFontName, mapFont } from './fonts.ts';

const BULLET_REF = 'local-pdf-bullet';
const ORDERED_REF = 'local-pdf-ordered';
const LIST_INDENT_TWIP = 360;

const HEADING_BY_LEVEL = {
  1: HeadingLevel.HEADING_1,
  2: HeadingLevel.HEADING_2,
  3: HeadingLevel.HEADING_3,
  4: HeadingLevel.HEADING_4,
} as const;

const ALIGNMENT = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.BOTH,
} as const;

export async function writeDocx(doc: SemanticDocument): Promise<Blob> {
  const defaultSize = doc.defaultFontSizePt > 0 ? doc.defaultFontSizePt : 10.5;
  // docx.js 9.7 给每个 ImageRun 都新建一个编号器，所有图片的 docPr id 全是 1；
  // Word 对重复 id 时好时坏，自己编号最稳
  const imageIds = { next: 1 };
  // 每段独立的自动有序列表分配递增的 numbering.instance，避免跨段续号
  const listState: ListNumberingState = { orderedInstance: 0, orderedLevel: null };

  const sections: ISectionOptions[] = doc.sections.map((section) => {
    listState.orderedLevel = null;
    return {
      properties: {
        page: {
          size: {
            width: ptToTwip(section.pageWidthPt),
            height: ptToTwip(section.pageHeightPt),
          },
          margin: {
            top: ptToTwip(section.margins.top),
            right: ptToTwip(section.margins.right),
            bottom: ptToTwip(section.margins.bottom),
            left: ptToTwip(section.margins.left),
          },
        },
      },
      headers:
        section.header.length > 0
          ? { default: new Header({ children: section.header.map((p) => renderParagraph(p)) }) }
          : undefined,
      footers:
        section.footer.length > 0
          ? { default: new Footer({ children: section.footer.map((p) => renderParagraph(p)) }) }
          : undefined,
      children: renderBlocks(
        section.blocks,
        imageIds,
        {
          width: section.pageWidthPt - section.margins.left - section.margins.right,
          height: section.pageHeightPt - section.margins.top - section.margins.bottom,
        },
        listState,
      ),
    };
  });

  const file = new Document({
    title: doc.metadata.title,
    creator: doc.metadata.author ?? 'Local PDF',
    description: `Local PDF · ${doc.metadata.sourceFileName}`,
    styles: {
      default: {
        document: {
          run: { size: ptToHalfPoint(defaultSize), font: mapFont(undefined, 'serif') },
          paragraph: { spacing: { line: 276, lineRule: 'auto' } },
        },
      },
    },
    numbering: { config: [bulletConfig(), orderedConfig()] },
    sections: sections.length > 0 ? sections : [{ children: [new Paragraph('')] }],
  });

  return Packer.toBlob(file);
}

function bulletConfig(): { reference: string; levels: ReturnType<typeof levelsFor> } {
  return { reference: BULLET_REF, levels: levelsFor('bullet') };
}

function orderedConfig(): { reference: string; levels: ReturnType<typeof levelsFor> } {
  return { reference: ORDERED_REF, levels: levelsFor('ordered') };
}

function levelsFor(kind: 'bullet' | 'ordered') {
  const bullets = ['•', '◦', '▪', '‣'];
  const formats = [
    LevelFormat.DECIMAL,
    LevelFormat.LOWER_LETTER,
    LevelFormat.LOWER_ROMAN,
    LevelFormat.DECIMAL,
  ];
  return [0, 1, 2, 3].map((level) => ({
    level,
    format: kind === 'bullet' ? LevelFormat.BULLET : formats[level],
    text: kind === 'bullet' ? bullets[level] : `%${level + 1}.`,
    alignment: AlignmentType.LEFT,
    style: {
      paragraph: {
        indent: {
          left: LIST_INDENT_TWIP * 2 * (level + 1),
          hanging: LIST_INDENT_TWIP,
        },
      },
    },
  }));
}

/** 版心尺寸（pt），图片超出就等比缩进去，否则 Word 里会压到页边距外 */
interface TextArea {
  readonly width: number;
  readonly height: number;
}

interface ListNumberingState {
  orderedInstance: number;
  orderedLevel: number | null;
}

/**
 * 分页写成下一段的"段前分页"，而不是单独一个带分页符的空段：
 * 上一页的内容刚好排满时，那个空段会被挤到下一页，再分一次页，Word 里就多出一张白纸
 */
function renderBlocks(
  blocks: readonly SemanticBlock[],
  imageIds: { next: number },
  area: TextArea,
  listState: ListNumberingState,
): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  let breakBefore = false;
  for (const block of blocks) {
    if (block.kind === 'page-break') {
      breakBefore = out.length > 0;
      continue;
    }
    const isAutoOrdered =
      block.kind === 'list-item' && block.ordered && block.literalMarker === undefined;
    if (isAutoOrdered) {
      if (listState.orderedLevel === null) {
        listState.orderedInstance++;
        listState.orderedLevel = block.level;
      } else if (block.level < listState.orderedLevel) {
        listState.orderedLevel = block.level;
      }
    } else if (
      block.kind !== 'list-item' ||
      listState.orderedLevel === null ||
      block.level <= listState.orderedLevel
    ) {
      listState.orderedLevel = null;
    }
    const rendered = renderBlock(block, imageIds, area, breakBefore, listState);
    if (breakBefore && rendered[0] instanceof Table) {
      out.push(new Paragraph({ pageBreakBefore: true, children: [] }));
    }
    breakBefore = false;
    out.push(...rendered);
  }
  return out;
}

function renderBlock(
  block: SemanticBlock,
  imageIds: { next: number },
  area: TextArea,
  breakBefore = false,
  listState: ListNumberingState = { orderedInstance: 1, orderedLevel: null },
): (Paragraph | Table)[] {
  switch (block.kind) {
    case 'paragraph':
      return [renderParagraph(block, breakBefore)];
    case 'heading':
      return [renderHeading(block, breakBefore)];
    case 'list-item':
      return [renderListItem(block, breakBefore, listState.orderedInstance)];
    case 'table':
      // Word 里两张紧邻的表会被合并，中间垫一个空段落隔开
      return [renderTable(block, area, listState), new Paragraph({ children: [] })];
    case 'image': {
      const id = imageIds.next++;
      const fit = Math.min(
        1,
        area.width > 0 ? area.width / Math.max(1, block.widthPt) : 1,
        area.height > 0 ? area.height / Math.max(1, block.heightPt) : 1,
      );
      return [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          pageBreakBefore: breakBefore || undefined,
          children: [
            new ImageRun({
              type: block.format === 'jpeg' ? 'jpg' : 'png',
              data: block.data,
              altText: { name: `image${id}`, description: '', title: '', id: String(id) },
              transformation: {
                width: Math.max(1, Math.round(ptToPx96(block.widthPt * fit))),
                height: Math.max(1, Math.round(ptToPx96(block.heightPt * fit))),
              },
            }),
          ],
        }),
      ];
    }
    case 'page-break':
      return [new Paragraph({ children: [new PageBreak()] })];
  }
}

function renderRuns(runs: readonly SemanticRun[], fallbackSize: number): ParagraphChild[] {
  if (runs.length === 0) return [];
  return runs.map((run) => {
    const style = {
      bold: run.bold,
      italics: run.italic,
      size: ptToHalfPoint(run.fontSize > 0 ? run.fontSize : fallbackSize),
      font: mapFont(
        run.fontName === undefined ? undefined : cleanFontName(run.fontName),
        run.fontFamily,
      ),
    };
    // 页码交给 Word 自己算，写死数字的话每页都会印成同一个页码
    if (run.field === 'page-number') {
      return new TextRun({ ...style, children: [PageNumber.CURRENT] });
    }
    return new TextRun({ ...style, text: sanitizeText(run.text) });
  });
}

/** 按字符数加权的中位字号与最大字号，避免段首小号上标导致 exact 行距裁切正文 */
function paragraphFontMetrics(runs: readonly SemanticRun[]): { median: number; max: number } {
  const weighted: { size: number; weight: number }[] = [];
  let max = 0;
  for (const run of runs) {
    if (run.fontSize <= 0) continue;
    if (run.fontSize > max) max = run.fontSize;
    const chars = run.field !== undefined ? 1 : run.text.trim().length;
    if (chars > 0) weighted.push({ size: run.fontSize, weight: chars });
  }
  if (weighted.length === 0) {
    const fallback = max > 0 ? max : 10.5;
    return { median: fallback, max: fallback };
  }
  weighted.sort((a, b) => a.size - b.size);
  const half = weighted.reduce((sum, w) => sum + w.weight, 0) / 2;
  let acc = 0;
  let med = weighted[weighted.length - 1].size;
  for (const w of weighted) {
    acc += w.weight;
    if (acc >= half) {
      med = w.size;
      break;
    }
  }
  return { median: med, max: Math.max(max, med) };
}

function renderParagraph(block: SemanticParagraph, breakBefore = false): Paragraph {
  const { median: size, max } = paragraphFontMetrics(block.runs);
  return new Paragraph({
    alignment: ALIGNMENT[block.alignment],
    pageBreakBefore: breakBefore || undefined,
    // 行距量准了的段落按原文分页，不让 Word 为了避免孤行把整行挪到下一页
    widowControl: block.lineRule === 'exact' ? false : undefined,
    indent:
      block.firstLineIndentPt > 0 ? { firstLine: ptToTwip(block.firstLineIndentPt) } : undefined,
    spacing: {
      after: ptToTwip(block.spaceAfterPt),
      before: ptToTwip(block.spaceBeforePt),
      // 行距按量到的基线间距写成绝对值，不用倍数：倍数行距乘的是字体自己的行高，
      // 微软雅黑这类行高 1.3 倍字号的字体会被撑得很稀，原来 3 页的文档排成 4 页。
      // 量准了的（多行段落）写 exact，Word 里的高度就和原文一样；估的写 atLeast；
      // 且行高不小于段内最大字号，避免小号上标在段首时裁切大字正文
      line: ptToTwip(Math.max(max, block.lineSpacing * size)),
      lineRule: block.lineRule ?? 'atLeast',
    },
    children: renderRuns(block.runs, size),
  });
}

function renderHeading(block: SemanticHeading, breakBefore = false): Paragraph {
  return new Paragraph({
    heading: HEADING_BY_LEVEL[block.level],
    alignment: block.alignment !== undefined ? ALIGNMENT[block.alignment] : undefined,
    keepNext: true,
    pageBreakBefore: breakBefore || undefined,
    // 原文里标题前后的空白已经量在相邻块的段后距里，这里不再额外加，否则页数会膨胀
    spacing: { before: 0, after: ptToTwip(block.spaceAfterPt ?? 6) },
    children: renderRuns(block.runs, 14),
  });
}

function renderListItem(
  block: SemanticListItem,
  breakBefore = false,
  orderedInstance?: number,
): Paragraph {
  const size = paragraphFontMetrics(block.runs).median;
  const level = Math.min(3, Math.max(0, block.level));

  // 中文数字、圆圈数字这类编号 Word 的自动编号还原不了，
  // 保留原始标记文本，只用缩进模拟列表外观
  if (block.literalMarker !== undefined) {
    return new Paragraph({
      pageBreakBefore: breakBefore || undefined,
      indent: {
        left: LIST_INDENT_TWIP * 2 * (level + 1),
        hanging: LIST_INDENT_TWIP,
      },
      spacing: { after: 60, line: 276, lineRule: 'auto' },
      children: renderRuns(block.runs, size),
    });
  }

  return new Paragraph({
    pageBreakBefore: breakBefore || undefined,
    numbering: {
      reference: block.ordered ? ORDERED_REF : BULLET_REF,
      level,
      instance: block.ordered ? orderedInstance : undefined,
    },
    spacing: { after: 60, line: 276, lineRule: 'auto' },
    children: renderRuns(block.runs, size),
  });
}

function renderTable(block: SemanticTable, area: TextArea, listState: ListNumberingState): Table {
  const border = block.bordered
    ? { style: BorderStyle.SINGLE, size: 4, color: '999999' }
    : { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const borders = { top: border, bottom: border, left: border, right: border };
  const rawWidths = block.columnWidthsPt.map((w) => Math.max(12, w));
  const rawTotal = rawWidths.reduce((a, b) => a + b, 0);
  // 表格总宽超出页面版心时等比缩放，避免压出右页边距
  const scale = area.width > 0 && rawTotal > area.width ? area.width / rawTotal : 1;
  const columnWidths = rawWidths.map((w) => ptToTwip(w * scale));
  const totalWidth = columnWidths.reduce((a, b) => a + b, 0);

  // 维护各行各列的占用状态，跨行合并（rowSpan）后准确算出每个单元格的真实起始列
  const occupied: boolean[][] = [];
  const rows = block.rows.map((row, r) => {
    let col = 0;
    return new TableRow({
      children: row.cells.map((cell) => {
        while (occupied[r]?.[col] === true) col++;
        const colSpan = Math.max(1, cell.colSpan);
        const rowSpan = Math.max(1, cell.rowSpan);
        for (let rr = r; rr < r + rowSpan; rr++) {
          occupied[rr] ??= [];
          for (let cc = col; cc < col + colSpan; cc++) occupied[rr][cc] = true;
        }
        let width = 0;
        for (let cc = col; cc < col + colSpan; cc++) width += columnWidths[cc] ?? 0;
        col += colSpan;

        let cellOrderedLevel: number | null = null;
        const children =
          cell.blocks.length > 0
            ? cell.blocks.map((b) => {
                if (b.kind === 'list-item' && b.ordered && b.literalMarker === undefined) {
                  if (cellOrderedLevel === null) {
                    listState.orderedInstance++;
                    cellOrderedLevel = b.level;
                  } else if (b.level < cellOrderedLevel) {
                    cellOrderedLevel = b.level;
                  }
                  return renderListItem(b, false, listState.orderedInstance);
                }
                if (
                  b.kind !== 'list-item' ||
                  cellOrderedLevel === null ||
                  b.level <= cellOrderedLevel
                ) {
                  cellOrderedLevel = null;
                }
                return b.kind === 'paragraph'
                  ? renderParagraph(b)
                  : b.kind === 'heading'
                    ? renderHeading(b)
                    : renderListItem(b);
              })
            : [new Paragraph({ children: [] })];

        return new TableCell({
          columnSpan: colSpan > 1 ? colSpan : undefined,
          rowSpan: rowSpan > 1 ? rowSpan : undefined,
          borders,
          width: width > 0 ? { size: width, type: WidthType.DXA } : undefined,
          margins: { top: 40, bottom: 40, left: 80, right: 80 },
          children,
        });
      }),
    });
  });

  return new Table({
    rows,
    columnWidths,
    width: { size: totalWidth, type: WidthType.DXA },
    borders,
  });
}
