import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS } from '../src/core/contracts/options.ts';
import { matchesPdfOutput } from '../src/hooks/useConversionQueue.ts';
import { isSvgItem } from '../src/hooks/useImageBatch.ts';
import type { ImageItem } from '../src/hooks/useImageBatch.ts';
import { DEFAULT_DOC_OPTIONS } from '../src/hooks/useToPdfQueue.ts';
import { isDocOptionsDefault } from '../src/ui/DocOptionsPanel.tsx';
import { isPdfOptionsDefault, resetPdfOptions } from '../src/ui/OptionsPanel.tsx';
import { acceptsFile, isImageFile, routeTool, toolById } from '../src/ui/tools.ts';
import { docOptionsDiffer } from '../src/ui/tools/DocToPdfTool.tsx';
import { summarizeImageBatch } from '../src/ui/tools/ImageTool.tsx';
import { pdfOptionsDiffer } from '../src/ui/tools/PdfConvertTool.tsx';

const file = (name: string, type = ''): File => new File(['x'], name, { type });

describe('工具收哪些文件', () => {
  it('按扩展名和 MIME 各认一遍', () => {
    expect(acceptsFile(toolById('pdf-to-word'), file('a.PDF'))).toBe(true);
    expect(acceptsFile(toolById('pdf-to-word'), file('blob', 'application/pdf'))).toBe(true);
    expect(acceptsFile(toolById('pdf-to-word'), file('a.docx'))).toBe(false);
    expect(acceptsFile(toolById('images-to-pdf'), file('blob', 'image/png'))).toBe(true);
    // Markdown 页顺带收图片，当作 .md 引用的素材
    expect(acceptsFile(toolById('markdown-to-pdf'), file('shot.png', 'image/png'))).toBe(true);
  });
});

describe('拖错页面时的分流', () => {
  it('PDF 归 PDF 转 Word，Word 归 Word 转 PDF，纯文本按 Markdown 处理', () => {
    expect(routeTool([file('a.pdf')])?.id).toBe('pdf-to-word');
    expect(routeTool([file('a.docx')])?.id).toBe('word-to-pdf');
    expect(routeTool([file('readme.txt')])?.id).toBe('markdown-to-pdf');
  });

  it('只有图片去图片转 PDF；.md 带着它引用的图片一起来则去 Markdown 转 PDF', () => {
    expect(routeTool([file('a.png', 'image/png'), file('b.jpg', 'image/jpeg')])?.id).toBe(
      'images-to-pdf',
    );
    expect(
      routeTool([file('notes.md'), file('x.png', 'image/png'), file('y.png', 'image/png')])?.id,
    ).toBe('markdown-to-pdf');
  });

  it('图片工具排在后面：拖到 PDF 页的图片仍去图片转 PDF；只有 HEIC 这类它收不下的才去图片压缩', () => {
    expect(routeTool([file('a.png', 'image/png')])?.id).toBe('images-to-pdf');
    expect(routeTool([file('IMG_0001.HEIC')])?.id).toBe('compress-images');
    expect(acceptsFile(toolById('convert-images'), file('scan.tif'))).toBe(true);
    expect(acceptsFile(toolById('resize-images'), file('icon.svg', 'image/svg+xml'))).toBe(true);
    expect(acceptsFile(toolById('compress-images'), file('a.pdf'))).toBe(false);
    expect(isImageFile(file('IMG_0001.HEIC'))).toBe(false);
  });

  it('谁都收不下就返回 null', () => {
    expect(routeTool([file('a.exe')])).toBeNull();
    expect(routeTool([])).toBeNull();
  });
});

describe('跨工具设置隔离与重转比对', () => {
  it('PDF 转图片改 DPI / 页码范围不影响 Word / Markdown 默认态与重置', () => {
    const withImageChanges = {
      ...DEFAULT_OPTIONS,
      pageImageDpi: 300,
      pageImageFormat: 'jpeg' as const,
      pageRange: '1-3',
    };
    expect(isPdfOptionsDefault(withImageChanges, 'docx', false)).toBe(true);
    expect(isPdfOptionsDefault(withImageChanges, 'markdown', false)).toBe(true);
    expect(isPdfOptionsDefault(withImageChanges, 'images', false)).toBe(false);

    const withDocChanges = { ...DEFAULT_OPTIONS, ocr: 'off' as const, extractImages: false };
    expect(isPdfOptionsDefault(withDocChanges, 'images', false)).toBe(true);
    expect(isPdfOptionsDefault(withDocChanges, 'docx', false)).toBe(false);

    // 重置 Word 设置时保留图片字段，重置图片设置时保留 Word 字段
    const mixed = { ...withImageChanges, ocr: 'off' as const };
    expect(resetPdfOptions(mixed, 'docx')).toMatchObject({
      ocr: DEFAULT_OPTIONS.ocr,
      pageImageDpi: 300,
      pageRange: '1-3',
    });
    expect(resetPdfOptions(mixed, 'images')).toMatchObject({
      ocr: 'off',
      pageImageDpi: DEFAULT_OPTIONS.pageImageDpi,
      pageRange: '',
    });
  });

  it('Markdown 改纸张/字号不点亮 Word 页默认态，也不触发 Word 任务重转提示', () => {
    const mdChanged = { ...DEFAULT_DOC_OPTIONS, pageSize: 'letter' as const, fontSize: 12 };
    expect(isDocOptionsDefault('word', mdChanged, 'auto')).toBe(true);
    expect(isDocOptionsDefault('markdown', mdChanged, 'auto')).toBe(false);
    expect(docOptionsDiffer(DEFAULT_DOC_OPTIONS, mdChanged, 'word')).toBe(false);
    expect(docOptionsDiffer(DEFAULT_DOC_OPTIONS, mdChanged, 'markdown')).toBe(true);
    expect(
      docOptionsDiffer(DEFAULT_DOC_OPTIONS, { ...DEFAULT_DOC_OPTIONS, cjk: 'ja' }, 'word'),
    ).toBe(true);
  });

  it('PDF 任务仅在当前工具相关设置改变时提示重转，且 clearFinished 按输出隔离', () => {
    const base = { ...DEFAULT_OPTIONS, output: 'docx' as const };
    expect(pdfOptionsDiffer(base, { ...base, pageImageDpi: 300 }, 'docx')).toBe(false);
    expect(pdfOptionsDiffer(base, { ...base, extractImages: false }, 'docx')).toBe(true);
    expect(
      pdfOptionsDiffer(
        { ...DEFAULT_OPTIONS, output: 'images', pageRange: '1-2' },
        { ...DEFAULT_OPTIONS, output: 'images', pageRange: ' 1-2 ' },
        'images',
      ),
    ).toBe(false);
    expect(
      pdfOptionsDiffer(
        { ...DEFAULT_OPTIONS, output: 'images', pageImageDpi: 150 },
        { ...DEFAULT_OPTIONS, output: 'images', pageImageDpi: 300 },
        'images',
      ),
    ).toBe(true);

    expect(matchesPdfOutput('images', 'docx')).toBe(false);
    expect(matchesPdfOutput('images', 'images')).toBe(true);
    expect(matchesPdfOutput('both', 'docx')).toBe(true);
    expect(matchesPdfOutput('both', 'markdown')).toBe(true);
    expect(matchesPdfOutput('both', 'images')).toBe(false);
  });

  it('无 MIME 的 .svg 文件在读头前也能识别为 SVG', () => {
    const item: ImageItem = {
      id: 'x',
      file: file('diagram.SVG', ''),
      path: '',
      url: '',
      header: null,
      previewable: true,
      status: 'ready',
    };
    expect(isSvgItem(item)).toBe(true);
  });

  it('图片底栏汇总在纯位图、纯 SVG 与位图+SVG 混批时口径一致', () => {
    const doneItem = (name: string, type: string, inSize: number, outSize: number): ImageItem => ({
      id: name,
      file: new File([new Uint8Array(inSize)], name, { type }),
      path: name,
      url: '',
      header: null,
      previewable: true,
      status: 'done',
      result: {
        blob: new Blob([new Uint8Array(outSize)], { type: 'image/png' }),
        url: '',
        name: name.replace(/\.svg$/i, '.png'),
        format: 'png',
        width: 100,
        height: 100,
        kept: false,
        notes: [],
      },
    });

    const png = doneItem('square.png', 'image/png', 9000, 289);
    const svg = doneItem('circle.svg', 'image/svg+xml', 140, 2048);

    // 纯位图
    expect(summarizeImageBatch([png])).toEqual({
      rasterCount: 1,
      svgCount: 0,
      before: 9000,
      after: 289,
      svgAfter: 0,
      totalAfter: 289,
    });
    // 纯 SVG
    expect(summarizeImageBatch([svg])).toEqual({
      rasterCount: 0,
      svgCount: 1,
      before: 0,
      after: 0,
      svgAfter: 2048,
      totalAfter: 2048,
    });
    // 位图 + SVG 混批：rasterCount 只数位图，SVG 单独记张数和输出体积
    expect(summarizeImageBatch([png, svg])).toEqual({
      rasterCount: 1,
      svgCount: 1,
      before: 9000,
      after: 289,
      svgAfter: 2048,
      totalAfter: 2337,
    });
  });
});
