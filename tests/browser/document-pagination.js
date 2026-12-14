// 在 Vite 开发站用 playwright-cli run-code --filename 执行。
// 合成样本覆盖文本框内页码域及超过百页后的累计舍入误差，不需要私有文档。
// prettier-ignore
async (page) => {
  const result = await page.evaluate(async () => {
    const { patchPageFields, prepareDocx } = await import('/src/core/pdfgen/word.ts');
    const { htmlToPdf } = await import('/src/core/pdfgen/html-to-pdf.ts');
    const { prepareMarkdown } = await import('/src/core/pdfgen/markdown.ts');
    const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const run = (inner) => `<w:r><w:rPr><w:sz w:val="24"/></w:rPr>${inner}</w:r>`;
    const complex = (instruction) => run('<w:fldChar w:fldCharType="begin"/>') + run(`<w:instrText>${instruction}</w:instrText>`) + run('<w:fldChar w:fldCharType="separate"/>') + run('<w:t>9</w:t>') + run('<w:fldChar w:fldCharType="end"/>');
    const wrap = (inner) => `<w:ftr xmlns:w="${ns}"><w:p>${inner}</w:p></w:ftr>`;
    const nested = wrap(run(`<w:pict><w:txbxContent><w:p>${complex(' PAGE ')}</w:p></w:txbxContent></w:pict>`) + run('<w:t>After textbox</w:t>'));
    const patched = patchPageFields(nested, { n: 0 });
    const doc = new DOMParser().parseFromString(patched, 'application/xml');
    if (doc.querySelector('parsererror') || doc.getElementsByTagNameNS(ns,'txbxContent').length !== 1 || !doc.documentElement.textContent.includes('After textbox') || doc.getElementsByTagNameNS(ns,'bookmarkStart').length !== 1 || doc.getElementsByTagNameNS(ns,'sz')[0]?.getAttributeNS(ns,'val') !== '24') throw new Error('Nested page field damaged XML or surrounding content');
    const ordinary = wrap(complex(' DATE ') + '<w:fldSimple w:instr="DATE"><w:r><w:t>cached date</w:t></w:r></w:fldSimple>');
    if (patchPageFields(ordinary, { n: 0 }) !== ordinary) throw new Error('Non-page fields changed');
    const totals = wrap('<w:fldSimple w:instr="NUMPAGES"><w:r><w:t>9</w:t></w:r></w:fldSimple>' + complex('SECTIONPAGES'));
    const totalDoc = new DOMParser().parseFromString(patchPageFields(totals, {n:1}), 'application/xml');
    if (totalDoc.getElementsByTagNameNS(ns,'bookmarkStart').length !== 2 || [...totalDoc.getElementsByTagNameNS(ns,'bookmarkStart')].some(el=>!el.getAttributeNS(ns,'name').includes('-pages-'))) throw new Error('Total page fields not patched');
    const nestedIf = wrap(run('<w:fldChar w:fldCharType="begin"/>') + run('<w:instrText> IF </w:instrText>') + complex('PAGE') + run('<w:fldChar w:fldCharType="end"/>'));
    if (patchPageFields(nestedIf, {n:0}) !== nestedIf) throw new Error('Nested non-page expression changed');
    const shared = wrap(run('<w:t>Before field</w:t><w:fldChar w:fldCharType="begin"/>') + run('<w:instrText>PAGE</w:instrText>') + run('<w:fldChar w:fldCharType="end"/><w:t>After field</w:t>'));
    if (patchPageFields(shared, {n:0}) !== shared) throw new Error('Text sharing a field run was removed');

    const count = 240;
    const output = await htmlToPdf(async (doc) => {
      const body = doc.createElement('div');
      body.style.fontFamily = 'Arial';
      for (let i=1;i<=count;i++) {
        const p=doc.createElement('p');
        p.style.cssText='margin:0;break-before:column;font:11pt Arial';
        p.textContent=`PAGE${String(i).padStart(3,'0')} END${String(i).padStart(3,'0')}`;
        body.append(p);
      }
      return [{body,geometry:{width:595.28,height:841.89,margins:{top:56.7,right:56.7,bottom:56.7,left:56.7},headerDistance:28,footerDistance:28}}];
    },{cjk:'zh-CN'});
    const { installInContextPdfWorker } = await import('/src/core/pdf/pdfjs-runtime.ts');
    installInContextPdfWorker();
    const { getDocument, OPS } = await import('/node_modules/.vite/deps/pdfjs-dist.js');
    const task = getDocument({data:output.bytes,useSystemFonts:true});
    const pdf = await task.promise;
    try {
      if (pdf.numPages !== count) throw new Error(`Expected ${count} pages, got ${pdf.numPages}`);
      for (let i=1;i<=count;i++) {
        const p=await pdf.getPage(i);
        const content=await p.getTextContent();
        const items=content.items.filter(item=>'str' in item);
        const text=items.map(item=>item.str).join('').replace(/\s/g,'');
        const expected=`PAGE${String(i).padStart(3,'0')}END${String(i).padStart(3,'0')}`;
        if (text !== expected || items.some(item=>item.transform[4]<55 || item.transform[4]+item.width>540)) throw new Error(`Text shifted or clipped on page ${i}`);
      }
    } finally { await task.destroy(); }

    // 1. 行内标签后前导空格保持真实词间距（不与粗体词粘连重叠）
    const spacing = await htmlToPdf(async (doc) => {
      const body = doc.createElement('div');
      body.innerHTML = '<p style="font:12pt Arial;margin:0">See <strong>bold</strong> text</p>';
      return [{body,geometry:{width:595.28,height:841.89,margins:{top:56.7,right:56.7,bottom:56.7,left:56.7},headerDistance:28,footerDistance:28}}];
    },{cjk:'zh-CN'});
    if (spacing.blob.size !== spacing.bytes.byteLength) throw new Error('HtmlToPdfResult blob/bytes size mismatch');
    const spacingTask = getDocument({data:spacing.bytes,useSystemFonts:true});
    const spacingPdf = await spacingTask.promise;
    let inlineGapAfterBold = 0;
    try {
      const items = (await (await spacingPdf.getPage(1)).getTextContent()).items.filter(item=>'str' in item && item.str.trim());
      const seeItem = items.find(item=>item.str.trim()==='See');
      const boldItem = items.find(item=>item.str.trim()==='bold');
      const textItem = items.find(item=>item.str.trim()==='text');
      if (!seeItem || !boldItem || !textItem) throw new Error(`Inline spacing items missing: ${JSON.stringify(items.map(i=>i.str))}`);
      const gapBefore = boldItem.transform[4] - (seeItem.transform[4] + seeItem.width);
      inlineGapAfterBold = textItem.transform[4] - (boldItem.transform[4] + boldItem.width);
      if (gapBefore < 1.5 || inlineGapAfterBold < 1.5) throw new Error(`Inline spacing collapsed: before=${gapBefore.toFixed(2)}, after=${inlineGapAfterBold.toFixed(2)}`);
    } finally { await spacingTask.destroy(); }

    // 2. 不等宽 Markdown 表格：table-layout: auto 自然分配列宽且不越界
    const uneven = await htmlToPdf((doc, signal) => prepareMarkdown(doc,
      `<table><thead><tr><th>#</th><th>Key</th><th>Description</th></tr></thead>` +
      `<tbody><tr><td>1</td><td>ID</td><td>${'Long description column needing wider horizontal space '.repeat(4)}</td></tr></tbody></table>`,
      new Map(), {pageSize:'a4',margin:'normal',fontSize:11}, signal), {cjk:'zh-CN'});
    const unevenTask = getDocument({data:uneven.bytes,useSystemFonts:true});
    const unevenPdf = await unevenTask.promise;
    let unevenDescX = 0;
    try {
      const items = (await (await unevenPdf.getPage(1)).getTextContent()).items.filter(item=>'str' in item && item.str.trim());
      const outside = items.filter(item=>item.transform[4]<55 || item.transform[4]+item.width>540);
      if (outside.length) throw new Error(`Uneven table overflowed: ${JSON.stringify(outside.map(i=>({str:i.str,x:i.transform[4],w:i.width})))}`);
      const desc = items.find(item=>item.str.includes('Description'));
      if (!desc) throw new Error('Uneven table third header missing');
      unevenDescX = desc.transform[4];
      // A4 正常边距 3 等分第 3 列起点约 378pt；table-layout: auto 时短列收缩，第 3 列应明显偏左
      if (unevenDescX >= 280) throw new Error(`Uneven table still equal-width (Description x=${unevenDescX.toFixed(1)})`);
    } finally { await unevenTask.destroy(); }

    // 3. 长竖图收敛在单页内容区内，不冲出纸底 MediaBox
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(0, 0, 200, 1200);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 600, 200, 600);
    const tallUrl = canvas.toDataURL('image/png');
    const tall = await htmlToPdf((doc, signal) => prepareMarkdown(doc,
      `<p>Before tall image</p><p><img src="${tallUrl}" alt="tall"/></p>`,
      new Map(), {pageSize:'a4',margin:'normal',fontSize:11}, signal), {cjk:'zh-CN'});
    const tallTask = getDocument({data:tall.bytes,useSystemFonts:true});
    const tallPdf = await tallTask.promise;
    let tallImgBox = null;
    try {
      const maxContentH = 841.89 - 56.7 * 2 + 2;
      for (let i=1;i<=tallPdf.numPages;i++) {
        const opList = await (await tallPdf.getPage(i)).getOperatorList();
        let lastMatrix = null;
        for (let k=0;k<opList.fnArray.length;k++) {
          if (opList.fnArray[k] === OPS.transform) lastMatrix = opList.argsArray[k];
          if (opList.fnArray[k] === OPS.paintImageXObject && lastMatrix) {
            const [w, , , h, x, y] = lastMatrix;
            tallImgBox = {page:i,w,h,x,y};
            if (h <= 0 || h > maxContentH || y < 50 || y + h > 841.89 - 50) {
              throw new Error(`Tall image overflowed MediaBox: ${JSON.stringify(tallImgBox)}`);
            }
          }
        }
      }
      if (!tallImgBox) throw new Error('Tall image was not painted in PDF');
    } finally { await tallTask.destroy(); }

    // 4. 百页右对齐页脚：第 120 页多位数页码整体左移，不向右溢出版心且不压住邻近文字
    const footerDoc = await htmlToPdf(async (doc) => {
      const body = doc.createElement('div');
      body.style.fontFamily = 'Arial';
      for (let i=1;i<=120;i++) {
        const p=doc.createElement('p');
        p.style.cssText='margin:0;break-before:column;font:11pt Arial';
        p.textContent=`BODY${i}`;
        body.append(p);
      }
      const footer = doc.createElement('div');
      footer.style.cssText = 'text-align:right;font:10pt Arial';
      footer.innerHTML = 'Page <span data-lp-field="page">1</span> / <span data-lp-field="pages">1</span>';
      return [{body,footer,geometry:{width:595.28,height:841.89,margins:{top:56.7,right:56.7,bottom:56.7,left:56.7},headerDistance:28,footerDistance:28}}];
    },{cjk:'zh-CN'});
    const footerTask = getDocument({data:footerDoc.bytes,useSystemFonts:true});
    const footerPdf = await footerTask.promise;
    try {
      const items = (await (await footerPdf.getPage(120)).getTextContent()).items.filter(item=>'str' in item && item.str.trim() && item.transform[5] < 60);
      const text = items.map(i=>i.str).join('');
      if (!text.includes('120') || !text.includes('Page')) throw new Error(`Page 120 footer missing expected text: ${text}`);
      const overflow = items.filter(i=>i.transform[4] + i.width > 541);
      if (overflow.length) throw new Error(`Page 120 right-aligned footer overflowed right margin: ${JSON.stringify(overflow.map(i=>({str:i.str,right:i.transform[4]+i.width})))}`);
      const sorted = [...items].sort((a,b)=>a.transform[4]-b.transform[4]);
      for (let k=1;k<sorted.length;k++) {
        if (sorted[k].transform[4] < sorted[k-1].transform[4] + sorted[k-1].width - 2) {
          throw new Error(`Page 120 footer items overlapped: ${JSON.stringify(sorted.map(i=>({str:i.str,x:i.transform[4],w:i.width})))}`);
        }
      }
    } finally { await footerTask.destroy(); }

    const wide = await htmlToPdf((doc, signal) => prepareMarkdown(doc,
      `<pre><code>中文${' '.repeat(50)}列名\n上海${' '.repeat(50)}数据</code></pre>` +
      `<table><tr>${Array.from({length:4},()=>`<td>https://example.invalid/${'longword'.repeat(18)}</td>`).join('')}</tr></table>`,
      new Map(), {pageSize:'a4',margin:'normal',fontSize:11}, signal), {cjk:'zh-CN'});
    const wideTask = getDocument({data:wide.bytes,cMapUrl:'/pdfjs/cmaps/',cMapPacked:true,useSystemFonts:true});
    const widePdf = await wideTask.promise;
    try {
      let text='';
      for (let i=1;i<=widePdf.numPages;i++) {
        const content=await (await widePdf.getPage(i)).getTextContent();
        const items=content.items.filter(item=>'str' in item);
        const outside = items.filter(item=>item.str.trim() && (item.transform[4]<55 || item.transform[4]+item.width>540));
        if (outside.length) throw new Error(`CJK spaces or wide table overflowed: ${JSON.stringify(outside.map(item=>({text:item.str,x:item.transform[4],width:item.width})))}`);
        text+=items.map(item=>item.str).join('');
      }
      if (!text.replace(/\s/g,'').includes('中文列名上海数据')) throw new Error('CJK preformatted content was lost');
    } finally { await wideTask.destroy(); }
    const { zipSync, strToU8 } = await import('/node_modules/.vite/deps/fflate.js');
    const relationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const legacy = async (ext, mime, bytes) => {
      const source = new Blob([zipSync({
        '[Content_Types].xml': strToU8(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="${ext}" ContentType="${mime}"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
        '_rels/.rels': strToU8(`<Relationships xmlns="${relationships}"><Relationship Id="document" Type="${office}/officeDocument" Target="word/document.xml"/></Relationships>`),
        'word/document.xml': strToU8(`<w:document xmlns:w="${ns}" xmlns:r="${office}" xmlns:v="urn:schemas-microsoft-com:vml"><w:body><w:p><w:r><w:pict><v:shape style="width:90pt;height:90pt"><v:imagedata r:id="image"/></v:shape></w:pict></w:r></w:p><w:p><w:r><w:t>After legacy image</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr></w:body></w:document>`),
        'word/_rels/document.xml.rels': strToU8(`<Relationships xmlns="${relationships}"><Relationship Id="image" Type="${office}/image" Target="media/image.${ext}"/></Relationships>`),
        [`word/media/image.${ext}`]: bytes,
      })]);
      return htmlToPdf((doc,signal)=>prepareDocx(doc,source,signal),{cjk:'zh-CN'});
    };
    const bitmap = await legacy('png','image/png',Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3f0AAAAASUVORK5CYII='),c=>c.charCodeAt(0)));
    const emf = await legacy('emf','image/x-emf',new Uint8Array([1,0,0,0]));
    if (bitmap.imagesSkipped!==0 || !new TextDecoder().decode(bitmap.bytes).includes('/Subtype /Image') || emf.imagesSkipped!==1 || !emf.unsupportedImageFormats.includes('EMF')) throw new Error('Legacy Word image was lost or unsupported format was not reported');

    // 5. Word 标题与段落级 keepNext 防孤行落页底：页底只剩标题高度时标题应与正文一起移至第 2 页
    const buildOrphanDocx = (mode, firstParagraphs, properties = '') => {
      const filler = firstParagraphs ??
        Array.from({length:27},(_,idx)=>`<w:p><w:pPr><w:spacing w:after="240" w:line="280" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t>Filler paragraph ${idx+1}</w:t></w:r></w:p>`).join('') +
        `<w:p><w:pPr><w:spacing w:after="480" w:line="280" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t>Filler paragraph 28</w:t></w:r></w:p>`;
      const styleDef = mode === 'style'
        ? `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepNext/><w:spacing w:before="120" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>`
        : `<w:style w:type="paragraph" w:styleId="PlainLead"><w:name w:val="plain lead"/><w:pPr><w:spacing w:before="120" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>`;
      const styleRef = mode === 'style' ? 'Heading1' : 'PlainLead';
      const inlineKeep = (mode === 'paragraph' ? '<w:keepNext/>' : '') + properties;
      return new Blob([zipSync({
        '[Content_Types].xml': strToU8(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`),
        '_rels/.rels': strToU8(`<Relationships xmlns="${relationships}"><Relationship Id="document" Type="${office}/officeDocument" Target="word/document.xml"/></Relationships>`),
        'word/_rels/document.xml.rels': strToU8(`<Relationships xmlns="${relationships}"><Relationship Id="styles" Type="${office}/styles" Target="styles.xml"/></Relationships>`),
        'word/styles.xml': strToU8(`<w:styles xmlns:w="${ns}">${styleDef}</w:styles>`),
        'word/document.xml': strToU8(`<w:document xmlns:w="${ns}"><w:body>${filler}<w:p><w:pPr><w:pStyle w:val="${styleRef}"/>${inlineKeep}</w:pPr><w:r><w:t>ORPHAN_GUARD_HEADING</w:t></w:r></w:p><w:p><w:pPr><w:spacing w:after="240" w:line="280" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t>ORPHAN_GUARD_BODY line one that wraps onto a second line so the body paragraph needs clear vertical room</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr></w:body></w:document>`),
      })]);
    };
    const locateMarkers = async (pdfBytes) => {
      const t = getDocument({data:pdfBytes,useSystemFonts:true});
      const p = await t.promise;
      let hPage = 0;
      let bPage = 0;
      try {
        for (let i=1;i<=p.numPages;i++) {
          const pageText = (await (await p.getPage(i)).getTextContent()).items.filter(item=>'str' in item).map(item=>item.str).join('');
          if (pageText.includes('ORPHAN_GUARD_HEADING')) hPage = i;
          if (pageText.includes('ORPHAN_GUARD_BODY')) bPage = i;
        }
        return {hPage, bPage, numPages: p.numPages};
      } finally { await t.destroy(); }
    };
    const controlPos = await locateMarkers((await htmlToPdf((doc,signal)=>prepareDocx(doc,buildOrphanDocx('none'),signal),{cjk:'zh-CN'})).bytes);
    const styleGuarded = await locateMarkers((await htmlToPdf((doc,signal)=>prepareDocx(doc,buildOrphanDocx('style'),signal),{cjk:'zh-CN'})).bytes);
    const paraGuarded = await locateMarkers((await htmlToPdf((doc,signal)=>prepareDocx(doc,buildOrphanDocx('paragraph'),signal),{cjk:'zh-CN'})).bytes);
    if (controlPos.hPage !== 1 || controlPos.bPage !== 2) throw new Error(`Orphan control did not split at page bottom as expected: ${JSON.stringify(controlPos)}`);
    if (styleGuarded.hPage !== 2 || styleGuarded.bPage !== 2) throw new Error(`Word style heading keepNext failed: ${JSON.stringify(styleGuarded)}`);
    if (paraGuarded.hPage !== 2 || paraGuarded.bPage !== 2) throw new Error(`Word paragraph keepNext failed: ${JSON.stringify(paraGuarded)}`);
    const headingPage = styleGuarded.hPage;
    const bodyPage = styleGuarded.bPage;

    // 6. Word 的段前分页直接写在段落上，既要在短页强制分页，也不能产生首张空白页。
    const lead = '<w:p><w:r><w:t>First page</w:t></w:r></w:p>';
    const breaks = [
      [lead, '<w:pageBreakBefore/>', 2],
      [lead, '<w:pageBreakBefore w:val="0"/>', 1],
      ['', '<w:pageBreakBefore/>', 1],
    ];
    for (const [prefix, property, expected] of breaks) {
      const source = buildOrphanDocx('style', prefix, property);
      const pos = await locateMarkers((await htmlToPdf((doc,signal)=>prepareDocx(doc,source,signal),{cjk:'zh-CN'})).bytes);
      if (pos.hPage !== expected || pos.bPage !== expected || pos.numPages !== expected)
        throw new Error(`Word paragraph pageBreakBefore expected page ${expected}: ${JSON.stringify(pos)}`);
    }

    return {fieldCases:5,pages:count,inlineGapAfterBold:Number(inlineGapAfterBold.toFixed(2)),unevenDescX:Number(unevenDescX.toFixed(1)),tallImgH:Number(tallImgBox.h.toFixed(1)),headingPage,bodyPage,wideContentPages:wide.pages,legacyImages:2,breakCases:breaks.length,remainingFrames:document.querySelectorAll('iframe').length};
  });
  if (result.remainingFrames !== 0) throw new Error('Conversion frame leaked');
  return result;
}
