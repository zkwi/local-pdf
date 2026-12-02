import './pdfjs-polyfill.ts';
import { strToU8, zipSync } from 'fflate';
import { getDocument, OPS } from 'pdfjs-dist';
import { describe, expect, it } from 'vitest';
import { installInContextPdfWorker } from '../src/core/pdf/pdfjs-runtime.ts';
import { ContentStream } from '../src/core/pdfgen/content.ts';
import { bulletFor, formatCounter, parseContent } from '../src/core/pdfgen/counters.ts';
import { PdfDocument } from '../src/core/pdfgen/document.ts';
import { parseColor } from '../src/core/pdfgen/dom-extract.ts';
import type { TextRun } from '../src/core/pdfgen/dom-extract.ts';
import {
  canonicalStack,
  classifyFamily,
  encodeUcs2,
  encodeWinAnsi,
  isWinAnsi,
  standardFontName,
} from '../src/core/pdfgen/fonts.ts';
import { resolvePageFields } from '../src/core/pdfgen/html-to-pdf.ts';
import { parseJpeg } from '../src/core/image/jpeg.ts';
import { markdownToHtml } from '../src/core/pdfgen/markdown.ts';
import { evaluateNumbering, parseNumberingCss } from '../src/core/pdfgen/numbering.ts';
import { placeImage } from '../src/core/pdfgen/page-layout.ts';
import { encodePngUpRgb } from '../src/core/pdfgen/raster.ts';
import { extractKeepNextStyles, withPageFields } from '../src/core/pdfgen/word.ts';
import { PdfBuilder, fmt, latin1, pdfTextString } from '../src/core/pdfgen/writer.ts';

const text = (bytes: Uint8Array): string => new TextDecoder('latin1').decode(bytes);

describe('PDF 写入器', () => {
  it('交叉引用表里的偏移量指向对应的对象', () => {
    const builder = new PdfBuilder();
    const first = builder.reserve();
    const second = builder.add('<< /Type /Catalog >>');
    builder.set(first, '<< /Type /Pages /Kids [] /Count 0 >>');
    const bytes = builder.build({ root: second });
    const s = text(bytes);
    expect(s.startsWith('%PDF-1.7\n')).toBe(true);
    const xrefAt = Number(/startxref\n(\d+)\n%%EOF/.exec(s)?.[1]);
    expect(s.slice(xrefAt, xrefAt + 4)).toBe('xref');
    const entries = [...s.slice(xrefAt).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    expect(entries).toHaveLength(2);
    expect(s.slice(entries[0], entries[0] + 7)).toBe('1 0 obj');
    expect(s.slice(entries[1], entries[1] + 7)).toBe('2 0 obj');
    expect(s).toContain('/Root 2 0 R');
  });

  it('流对象带 Length，压缩时加 FlateDecode', () => {
    const builder = new PdfBuilder();
    const raw = builder.addStream(' /Foo /Bar', latin1('hello'), false);
    const packed = builder.addStream('', latin1('hello hello hello hello'), true);
    const bytes = builder.build({ root: raw });
    const s = text(bytes);
    expect(s).toContain('<< /Foo /Bar /Length 5 >>\nstream\nhello\nendstream');
    const at = s.indexOf(`${packed} 0 obj\n<< /Filter /FlateDecode /Length`);
    expect(at).toBeGreaterThan(0);
    // zlib 头：0x78 开头（CMF），阅读器的 FlateDecode 靠它识别
    const streamAt = s.indexOf('stream\n', at) + 7;
    expect(bytes[streamAt]).toBe(0x78);
  });

  it('数字和文本串的格式', () => {
    expect(fmt(10)).toBe('10');
    expect(fmt(10.5)).toBe('10.5');
    expect(fmt(0.123456)).toBe('0.123');
    expect(fmt(-2.5)).toBe('-2.5');
    expect(pdfTextString('Ab')).toBe('<feff00410062>');
  });

  it('文档：页面树、字体和图片资源、链接注释', () => {
    const doc = new PdfDocument({ cjk: 'zh-CN', title: '测试' });
    const f1 = doc.font('sans', true, false, false);
    const f2 = doc.font('serif', false, false, true);
    expect(doc.font('sans', true, false, false)).toBe(f1);
    const im = doc.addImage('a', {
      filter: 'flate',
      colorSpace: 'rgb',
      data: new Uint8Array([255, 0, 0]),
      width: 1,
      height: 1,
    });
    const cs = new ContentStream();
    cs.text({ font: f1, size: 12, x: 10, y: 20, hex: encodeWinAnsi('Hi'), color: [0, 0, 0] });
    cs.text({
      font: f2,
      size: 12,
      x: 10,
      y: 40,
      hex: encodeUcs2('你好'),
      color: [0, 0, 1],
      fakeBold: true,
    });
    cs.image(im, 0, 0, 100, 50, 90);
    doc.addPage({
      width: 200,
      height: 100,
      content: cs.toString(),
      links: [{ x: 1, y: 2, width: 3, height: 4, url: 'https://example.com/a b' }],
    });
    const s = text(doc.finish());
    expect(s).toContain('/BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding');
    expect(s).toContain('/BaseFont /STSong-Light /Encoding /UniGB-UCS2-H');
    expect(s).toContain('/Ordering (GB1)');
    expect(s).toContain('/MediaBox [0 0 200 100]');
    expect(s).toContain('/Count 1');
    expect(s).toContain('/URI (https://example.com/a%20b)');
    expect(s).toContain('/Title <feff6d4b8bd5>');
    expect(cs.toString()).toContain('q 0 -50 100 0 0 50 cm /Im1 Do Q');
    expect(cs.toString()).toContain('2 Tr');
  });
});

describe('字体编码', () => {
  it('WinAnsi 覆盖 Latin-1 和常见标点，其余归到中日韩字体', () => {
    expect(isWinAnsi('A'.codePointAt(0)!)).toBe(true);
    expect(isWinAnsi('é'.codePointAt(0)!)).toBe(true);
    expect(isWinAnsi('€'.codePointAt(0)!)).toBe(true);
    expect(isWinAnsi('中'.codePointAt(0)!)).toBe(false);
    expect(encodeWinAnsi('A€"')).toBe('<418022>');
    expect(encodeWinAnsi('“x”')).toBe('<937894>');
    expect(encodeUcs2('中a')).toBe('<4e2d0061>');
  });

  it('字体族归类与标准字体名', () => {
    expect(classifyFamily('"Times New Roman", serif')).toBe('serif');
    expect(classifyFamily('SimSun')).toBe('serif');
    expect(classifyFamily('Consolas, monospace')).toBe('mono');
    expect(classifyFamily('Calibri, sans-serif')).toBe('sans');
    expect(standardFontName('serif', true, true)).toBe('Times-BoldItalic');
    expect(standardFontName('mono', false, false)).toBe('Courier');
    expect(classifyFamily(canonicalStack('serif'))).toBe('serif');
    expect(classifyFamily(canonicalStack('mono'))).toBe('mono');
    expect(classifyFamily(canonicalStack('sans'))).toBe('sans');
  });
});

describe('JPEG 头', () => {
  it('读出 SOF 里的尺寸和分量数，以及 EXIF 方向', () => {
    // SOI, APP1(Exif, 小端 TIFF, IFD0 一个条目 Orientation=6), SOF0 3 分量 4x2, SOS
    const exif = [
      0xff, 0xe1, 0x00, 0x1e, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x49, 0x49, 0x2a, 0x00, 0x08,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x06, 0x00,
      0x00, 0x00,
    ];
    const sof = [0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x02, 0x00, 0x04, 0x03, 0x01, 0x22, 0x00];
    const bytes = Uint8Array.from([0xff, 0xd8, ...exif, ...sof, 0xff, 0xda, 0x00, 0x02]);
    expect(parseJpeg(bytes)).toEqual({ width: 4, height: 2, components: 3, orientation: 6 });
    expect(parseJpeg(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

describe('图片页面排版', () => {
  it('随图片：页面就是图片加边距', () => {
    expect(placeImage(300, 200, { pageSize: 'fit', orientation: 'auto', margin: 'none' })).toEqual({
      pageWidth: 300,
      pageHeight: 200,
      x: 0,
      y: 0,
      width: 300,
      height: 200,
    });
  });

  it('A4 自动方向：横图横放，等比缩放居中', () => {
    const p = placeImage(3000, 2000, { pageSize: 'a4', orientation: 'auto', margin: 'normal' });
    expect(p.pageWidth).toBeCloseTo(841.89, 2);
    expect(p.pageHeight).toBeCloseTo(595.28, 2);
    // 3:2 的图比 A4 横版更"方"，受高度限制
    expect(p.height).toBeCloseTo(595.28 - 56.7 * 2, 2);
    expect(p.width).toBeCloseTo(p.height * 1.5, 2);
    expect(p.y).toBeCloseTo(56.7, 2);
    expect(p.x).toBeCloseTo((p.pageWidth - p.width) / 2, 2);
  });

  it('固定纸张时小图也放大到填满内容区', () => {
    const p = placeImage(100, 100, { pageSize: 'letter', orientation: 'portrait', margin: 'none' });
    expect(p.width).toBe(612);
    expect(p.height).toBe(612);
    expect(p.y).toBe((792 - 612) / 2);
  });
});

describe('计数器样式', () => {
  it('各种编号格式', () => {
    expect(formatCounter(4, 'decimal')).toBe('4');
    expect(formatCounter(3, 'lower-alpha')).toBe('c');
    expect(formatCounter(28, 'upper-alpha')).toBe('AB');
    expect(formatCounter(14, 'lower-roman')).toBe('xiv');
    expect(formatCounter(2024, 'upper-roman')).toBe('MMXXIV');
    expect(formatCounter(7, 'decimal-leading-zero')).toBe('07');
    expect(formatCounter(11, 'cjk-ideographic')).toBe('十一');
    expect(formatCounter(21, 'simp-chinese-informal')).toBe('二十一');
    expect(formatCounter(105, 'simp-chinese-informal')).toBe('一百〇五');
    expect(formatCounter(3, 'simp-chinese-formal')).toBe('叁');
    expect(formatCounter(2024, 'cjk-decimal')).toBe('二〇二四');
    expect(formatCounter(1, 'disc')).toBe('•');
    expect(bulletFor(4)).toBe('◦');
  });

  it('解析 docx-preview 生成的 content 值', () => {
    expect(
      parseContent('""counter(docx-num-3-0, decimal)"."counter(docx-num-3-1, lower-alpha)")\\9"'),
    ).toEqual([
      { kind: 'counter', name: 'docx-num-3-0', style: 'decimal' },
      { kind: 'text', text: '.' },
      { kind: 'counter', name: 'docx-num-3-1', style: 'lower-alpha' },
      { kind: 'text', text: ')\t' },
    ]);
  });
});

describe('Word 自动编号求值', () => {
  const css = `
p.docx-num-1-0:before {\r\n  content: ""counter(docx-num-1-0, decimal)".\\9";\r\n  counter-increment: docx-num-1-0;\r\n}\r\n
p.docx-num-1-0 {\r\n  display: list-item;\r\n  list-style-type: none;\r\n  counter-set: docx-num-1-1 0;\r\n}\r\n
p.docx-num-1-1:before {\r\n  content: ""counter(docx-num-1-0, decimal)"."counter(docx-num-1-1, decimal)"\\9";\r\n  counter-increment: docx-num-1-1;\r\n}\r\n
p.docx-num-1-1 {\r\n  display: list-item;\r\n  list-style-type: none;\r\n}\r\n
p.docx-num-2-0:before {\r\n  content: "\\f0b7\\9";\r\n  counter-increment: docx-num-2-0;\r\n  font-family: Symbol;\r\n}\r\n
p.docx-num-2-0 {\r\n  display: list-item;\r\n  list-style-type: none;\r\n}\r\n
:root {\r\n  counter-reset: docx-num-1-0 0 docx-num-1-1 0 docx-num-2-0 0;\r\n}\r\n`;

  it('多级编号：上级出现时下级归零', () => {
    const sheet = parseNumberingCss(css);
    expect(sheet.rules.get('docx-num-2-0')?.fontFamily).toBe('Symbol');
    const labels = evaluateNumbering(
      [
        'docx-num-1-0',
        'docx-num-1-1',
        'docx-num-1-1',
        'docx-num-1-0',
        'docx-num-1-1',
        'docx-num-2-0',
        'docx-num-2-0',
      ],
      sheet,
    );
    expect(labels).toEqual(['1.\t', '1.1\t', '1.2\t', '2.\t', '2.1\t', '\uf0b7\t', '\uf0b7\t']);
  });

  it('引用上级计数器时用上级自己的格式，不是本级的', () => {
    const sheet = parseNumberingCss(
      'p.docx-num-3-0:before { content: ""counter(docx-num-3-0, decimal)"."; counter-increment: docx-num-3-0; }\n' +
        'p.docx-num-3-1:before { content: ""counter(docx-num-3-0, lower-alpha)"."counter(docx-num-3-1, lower-alpha)")"; counter-increment: docx-num-3-1; }\n' +
        ':root { counter-reset: docx-num-3-0 0 docx-num-3-1 0; }',
    );
    expect(evaluateNumbering(['docx-num-3-0', 'docx-num-3-1', 'docx-num-3-1'], sheet)).toEqual([
      '1.',
      '1.a)',
      '1.b)',
    ]);
  });

  it('start 不是 1 的列表从 counter-reset 的值接着数', () => {
    const sheet = parseNumberingCss(
      'p.docx-num-5-0:before { content: counter(docx-num-5-0, upper-roman) ; counter-increment: docx-num-5-0; }\n:root { counter-reset: docx-num-5-0 3; }',
    );
    expect(evaluateNumbering(['docx-num-5-0', 'docx-num-5-0'], sheet)).toEqual(['IV', 'V']);
  });
});

describe('Markdown → HTML', () => {
  it('GFM 表格、任务列表、代码块，front matter 被去掉', async () => {
    const html = await markdownToHtml(
      '---\ntitle: x\n---\n# 标题\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] done\n\n```js\nlet a = 1;\n```\n',
    );
    expect(html).not.toContain('title: x');
    expect(html).toContain('<h1>标题</h1>');
    expect(html).toContain('<table>');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('<pre><code class="language-js">');
  });
});

describe('颜色与半透明白底预乘', () => {
  it('解析小数与百分比 alpha 并在白底预乘，极低透明直接忽略', () => {
    expect(parseColor('')).toBeNull();
    expect(parseColor('transparent')).toBeNull();
    expect(parseColor('rgba(0, 0, 0, 0)')).toBeNull();
    expect(parseColor('rgba(0, 0, 0, 0.02)')).toBeNull();
    expect(parseColor('rgb(0 0 0 / 1%)')).toBeNull();

    const gray = parseColor('rgba(0, 0, 0, 0.08)');
    expect(gray).not.toBeNull();
    expect(gray![0]).toBeCloseTo(0.92, 4);
    expect(gray![1]).toBeCloseTo(0.92, 4);
    expect(gray![2]).toBeCloseTo(0.92, 4);

    const grayPct = parseColor('rgb(0 0 0 / 8%)');
    expect(grayPct).not.toBeNull();
    expect(grayPct![0]).toBeCloseTo(0.92, 4);

    const tint = parseColor('rgba(255, 0, 0, 50%)');
    expect(tint).not.toBeNull();
    expect(tint![0]).toBeCloseTo(1, 4);
    expect(tint![1]).toBeCloseTo(0.5, 4);
    expect(tint![2]).toBeCloseTo(0.5, 4);

    expect(parseColor('rgb(0, 0, 0)')).toEqual([0, 0, 0]);
    expect(parseColor('rgba(0, 0, 0, 1)')).toEqual([0, 0, 0]);
  });
});

describe('零拷贝 buildBlob 与 PNG Predictor 12 压缩', () => {
  it('buildBlob() / finishBlob() 与 build() / finish() 逐字节一致', async () => {
    const builder = new PdfBuilder();
    const pages = builder.reserve();
    const stream = builder.addStream(' /Custom 1', latin1('hello world '.repeat(20)), true);
    const catalog = builder.add(`<< /Type /Catalog /Pages ${pages} 0 R /Extra ${stream} 0 R >>`);
    builder.set(pages, '<< /Type /Pages /Kids [] /Count 0 >>');
    const bytes = builder.build({ root: catalog });
    const blob = builder.buildBlob({ root: catalog });
    expect(blob.type).toBe('application/pdf');
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes);

    const doc = new PdfDocument({ cjk: 'zh-CN', title: '零拷贝' });
    const f1 = doc.font('sans', false, false, false);
    const cs = new ContentStream();
    cs.text({ font: f1, size: 12, x: 20, y: 20, hex: encodeWinAnsi('Hello'), color: [0, 0, 0] });
    doc.addPage({ width: 200, height: 100, content: cs.toString(), fonts: cs.fonts });
    const docBlob = doc.finishBlob();
    const docBytes = doc.finish();
    expect(docBlob.type).toBe('application/pdf');
    expect(new Uint8Array(await docBlob.arrayBuffer())).toEqual(docBytes);
  });

  it('无损 RGB 图像采用 PNG Up 滤波 (/Predictor 12) 可显著缩小体积且 pdf.js 逐像素还原', async () => {
    installInContextPdfWorker();
    const width = 160;
    const height = 120;
    const rgba = new Uint8Array(width * height * 4);
    const rawRgb = new Uint8Array(width * height * 3);
    // 模拟截图/图表：平滑纵向色带 + 锐利色块，最典型的高压缩收益场景
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const r = x < 40 ? 245 : (x * 3 + y * 2) & 0xff;
        const g = y < 30 ? 248 : (x * 2 + y * 3) & 0xff;
        const b = x >= 120 ? 32 : (x + y * 4) & 0xff;
        const p4 = (y * width + x) * 4;
        rgba[p4] = r;
        rgba[p4 + 1] = g;
        rgba[p4 + 2] = b;
        rgba[p4 + 3] = 255;
        const p3 = (y * width + x) * 3;
        rawRgb[p3] = r;
        rawRgb[p3 + 1] = g;
        rawRgb[p3 + 2] = b;
      }
    }

    const makePdf = (usePredictor: boolean): Uint8Array => {
      const doc = new PdfDocument({ cjk: 'zh-CN' });
      const name = doc.addImage(
        'shot',
        usePredictor
          ? {
              filter: 'flate',
              colorSpace: 'rgb',
              predictor: 12,
              data: encodePngUpRgb(rgba, width, height),
              width,
              height,
            }
          : { filter: 'flate', colorSpace: 'rgb', data: rawRgb, width, height },
      );
      const cs = new ContentStream();
      cs.image(name, 0, 0, width, height);
      doc.addPage({ width, height, content: cs.toString(), images: cs.images });
      return doc.finish();
    };

    const rawPdf = makePdf(false);
    const predPdf = makePdf(true);
    expect(text(predPdf)).toContain(
      `/DecodeParms << /Predictor 12 /Colors 3 /BitsPerComponent 8 /Columns ${width} >>`,
    );
    expect(predPdf.byteLength).toBeLessThan(rawPdf.byteLength * 0.5);

    const task = getDocument({ data: predPdf, useSystemFonts: true });
    try {
      const pdf = await task.promise;
      const page = await pdf.getPage(1);
      const ops = await page.getOperatorList();
      const paintIdx = ops.fnArray.indexOf(OPS.paintImageXObject);
      expect(paintIdx).toBeGreaterThanOrEqual(0);
      const imgId = ops.argsArray[paintIdx][0] as string;
      const decoded = await new Promise<{
        width: number;
        height: number;
        kind: number;
        data: Uint8ClampedArray;
      }>((resolve) => page.objs.get(imgId, resolve));
      expect(decoded.width).toBe(width);
      expect(decoded.height).toBe(height);
      const stride = decoded.data.length / (width * height);
      expect(stride === 3 || stride === 4).toBe(true);
      for (let i = 0; i < width * height; i++) {
        expect(decoded.data[i * stride]).toBe(rawRgb[i * 3]);
        expect(decoded.data[i * stride + 1]).toBe(rawRgb[i * 3 + 1]);
        expect(decoded.data[i * stride + 2]).toBe(rawRgb[i * 3 + 2]);
      }
    } finally {
      await task.destroy();
    }
  });
});

describe('Word 预处理过滤解压与标题防孤行样式', () => {
  it('提取 styles.xml 中带 keepNext / heading / outlineLvl 及其继承样式，尊重显式关闭', () => {
    const stylesXml = `
      <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:style w:type="paragraph" w:styleId="Normal">
          <w:name w:val="Normal"/>
        </w:style>
        <w:style w:type="paragraph" w:styleId="1">
          <w:name w:val="heading 1"/>
          <w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="SubHeading">
          <w:name w:val="Custom Sub"/>
          <w:basedOn w:val="1"/>
        </w:style>
        <w:style w:type="paragraph" w:styleId="NoKeepChild">
          <w:basedOn w:val="1"/>
          <w:pPr><w:keepNext w:val="0"/></w:pPr>
        </w:style>
      </w:styles>`;
    const styles = extractKeepNextStyles(stylesXml);
    expect(styles).toContain('1');
    expect(styles).toContain('SubHeading');
    expect(styles).not.toContain('Normal');
    expect(styles).not.toContain('NoKeepChild');
  });

  it('自闭合 <w:style .../> 不会吞掉紧随其后的 Heading1 样式', () => {
    const stylesXml = `
      <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:style w:type="character" w:styleId="EmptyChar"/>
        <w:style w:type="paragraph" w:styleId="Heading1">
          <w:name w:val="heading 1"/>
          <w:pPr><w:keepNext/></w:pPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="EmptyPara" />
        <w:style w:type="paragraph" w:styleId="Heading2">
          <w:basedOn w:val="Heading1"/>
        </w:style>
      </w:styles>`;
    const styles = extractKeepNextStyles(stylesXml);
    expect(styles).toContain('Heading1');
    expect(styles).toContain('Heading2');
    expect(styles).not.toContain('EmptyChar');
    expect(styles).not.toContain('EmptyPara');
  });

  it('无页码域与无内联 keepNext 时按 filter 仅解 XML，跳过 word/media/* 且原样返回 Blob', async () => {
    const bytes = zipSync({
      'word/document.xml': strToU8(
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Plain</w:t></w:r></w:p></w:body></w:document>',
      ),
      'word/styles.xml': strToU8(
        '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepNext/></w:pPr></w:style></w:styles>',
      ),
      'word/media/huge.png': [new Uint8Array(64).fill(7), { level: 0 }],
    });
    // 把 word/media/huge.png 在中央目录和本地头里的压缩方式改成未知算法 99：
    // 若未用 filter 跳过媒体文件，unzipSync 会立刻抛错；过滤解压则会完全忽略它
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const marker = 'word/media/huge.png';
    const rawStr = text(bytes);
    const localNameAt = rawStr.indexOf(marker);
    const centralNameAt = rawStr.lastIndexOf(marker);
    expect(localNameAt).toBeGreaterThan(30);
    expect(centralNameAt).toBeGreaterThan(localNameAt);
    view.setUint16(localNameAt - 22, 99, true);
    view.setUint16(centralNameAt - 36, 99, true);

    const file = new Blob([bytes as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const preprocessed = await withPageFields(file);
    expect(preprocessed.source).toBe(file);
    expect(preprocessed.keepNextStyles).toEqual(['Heading1']);
  });
});

describe('百页文档页码域水平偏移修正', () => {
  const makeRun = (overrides: Partial<TextRun>): TextRun => ({
    kind: 'text',
    page: 0,
    x: 0,
    baseline: 780,
    width: 6,
    size: 11,
    family: 'sans',
    bold: false,
    italic: false,
    cjk: false,
    color: [0, 0, 0],
    text: '1',
    letterSpacing: 0,
    underline: false,
    strike: false,
    align: 'left',
    ...overrides,
  });

  it('右对齐页脚在 ≥100 页时保持右缘贴齐且不压住左侧文字', () => {
    const ops: TextRun[] = [
      makeRun({ x: 400, width: 30, text: 'Page ', align: 'right' }),
      makeRun({ x: 430, width: 6, text: '1', field: 'page', align: 'right' }),
      makeRun({ x: 436, width: 16, text: ' of ', align: 'right' }),
      makeRun({ x: 452, width: 6, text: '1', field: 'pages', align: 'right' }),
    ];
    const resolved = resolvePageFields(ops, 123, 240) as TextRun[];
    expect(resolved.map((r) => r.text)).toEqual(['Page ', '123', ' of ', '240']);
    // 末项右缘保持在原 458，不向右溢出
    expect(resolved[3].x + resolved[3].width).toBeCloseTo(458, 3);
    // 各相邻片段首尾紧贴、零重叠
    for (let i = 1; i < resolved.length; i++) {
      expect(resolved[i].x).toBeCloseTo(resolved[i - 1].x + resolved[i - 1].width, 3);
    }
  });

  it('居中与左对齐页脚展开三位数页码后不压住右侧文字，且不影响远处其他文本', () => {
    const centered: TextRun[] = [
      makeRun({ x: 290, width: 8, text: '- ', align: 'center' }),
      makeRun({ x: 298, width: 6, text: '1', field: 'page', align: 'center' }),
      makeRun({ x: 304, width: 8, text: ' -', align: 'center' }),
    ];
    const cRes = resolvePageFields(centered, 123, 240) as TextRun[];
    const origMid = (290 + 312) / 2;
    const newMid = (cRes[0].x + (cRes[2].x + cRes[2].width)) / 2;
    expect(newMid).toBeCloseTo(origMid, 3);
    expect(cRes[1].x).toBeCloseTo(cRes[0].x + cRes[0].width, 3);
    expect(cRes[2].x).toBeCloseTo(cRes[1].x + cRes[1].width, 3);

    const mixed: TextRun[] = [
      makeRun({ x: 50, width: 80, text: 'Doc Title', align: 'left' }),
      makeRun({ x: 480, width: 6, text: '1', field: 'page', align: 'right' }),
    ];
    const mRes = resolvePageFields(mixed, 123, 240) as TextRun[];
    expect(mRes[0].x).toBe(50);
    expect(mRes[1].x + mRes[1].width).toBeCloseTo(486, 3);
  });
});
