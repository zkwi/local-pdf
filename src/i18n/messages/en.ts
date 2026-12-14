import type { Messages } from './zh-CN.ts';

export const en: Messages = {
  'app.title': 'Local PDF',
  'app.loading': 'Loading the tool… Reload if it takes too long.',
  'app.noScript': 'Enable JavaScript to convert files in this browser.',
  'app.tagline': 'Your PDF stays local. Everything runs inside your browser, nothing is uploaded.',
  'app.badgeLocal': 'Runs locally',
  'app.badgeLocalTitle': 'Files are processed in your browser without uploading them',
  'app.language': 'Language',
  'app.docTitle': 'PDF to Word (DOCX) with OCR for Scans · Local PDF',

  'drop.title': 'Drop PDF files here, or click to choose',
  'drop.hint': 'Multiple files supported\u00a0· files never leave this computer',

  'drop.choose': 'Choose PDF files',
  'drop.overlay': 'Drop to start converting',
  'drop.rejected.one': '1 file was skipped because it is not a PDF',
  'drop.rejected.other': '{count} files were skipped because they are not PDFs',

  'summary.pages.one': '1 page',
  'summary.pages.other': '{count} pages',
  'summary.characters.one': '1 character',
  'summary.characters.other': '{count} characters',
  'summary.tables.one': '1 table',
  'summary.tables.other': '{count} tables',
  'summary.images.one': '1 image',
  'summary.images.other': '{count} images',
  'summary.ocrPages.one': 'OCR on 1 page',
  'summary.ocrPages.other': 'OCR on {count} pages',
  'summary.lowConfidence.one': '1 page worth checking',
  'summary.lowConfidence.other': '{count} pages worth checking',
  'app.github': 'GitHub repository',
  'drop.more': 'Add more PDFs: drop them here, or click to choose',
  'drop.paste': 'You can also paste a file with Ctrl+V',
  'drop.sample': 'No file at hand? Try a sample PDF',
  'drop.sampleFailed': 'The sample could not be loaded, please try again later',
  'footer.source': 'Source',
  'footer.issues': 'Report an issue',
  'footer.version': 'Version {version}',
  'footer.builtWith': 'Built with pdf.js · docx.js · PaddleOCR.js · remark',
  'feedback.report': 'Report this problem',
  'feedback.quality': 'Output looks wrong? Report it',
  'feedback.hint':
    'Opens a GitHub issue form prefilled with the version, browser and error details. Your file is not included.',

  'output.label': 'Convert to',
  'output.docx': 'Word',
  'output.markdown': 'Markdown',
  'output.both': 'Both',
  'output.docx.hint': 'Creates a .docx with paragraphs, tables, images, headers and footers.',
  'output.markdown.hint':
    'Creates a .md file; zipped together with images when the document has any.',
  'output.both.hint': 'Word and Markdown from the same recognition result.',
  'output.images': 'Images',
  'output.images.hint':
    'Renders every page as an image, zipped when there is more than one; format, resolution and page range are under "More options".',

  'images.label': 'Image output',
  'images.format.label': 'Format',
  'images.format.png.hint': 'PNG is lossless: the sharpest text and lines, but larger files.',
  'images.format.jpeg.hint':
    'JPEG is compact, good for scans and photos; text edges get slightly soft.',
  'images.dpi.label': 'Resolution',
  'images.dpi.96.hint': 'Enough for viewing on screen; smallest files.',
  'images.dpi.150.hint': 'A balance of sharpness and size; fine for most uses.',
  'images.dpi.300.hint': 'Print quality; large files and slower conversion.',
  'images.size.hint': 'An A4 page comes out at about {width} × {height} pixels.',
  'job.download.image': 'Download image',
  'job.download.image-bundle': 'Download images (zip)',
  'stage.rendering': 'Rendering',
  'progress.rendering': 'Rendering page {page} of {total}',
  'progress.writing-images': 'Packing the images…',

  'nav.label': 'Tools',
  'nav.fromPdf': 'From PDF',
  'nav.toPdf': 'To PDF',
  'nav.word': 'Word',
  'nav.markdown': 'Markdown',
  'nav.images': 'Images',
  'nav.activity.saved': '{tool}, {count} items kept',
  'nav.activity.busy': '{tool}, processing {count} items',
  'tool.docTitle': '{tool} in your browser · Local PDF',
  'tool.pdf-to-word.title': 'PDF to Word',
  'tool.pdf-to-word.lede':
    'Turn a PDF into an editable Word document with paragraphs, tables and images. Scanned pages use OCR automatically.',
  'tool.pdf-to-markdown.docTitle': 'PDF to Markdown (.md) with Images and Tables · Local PDF',
  'tool.pdf-to-markdown.title': 'PDF to Markdown',
  'tool.pdf-to-markdown.lede':
    'Extract headings, lists and tables from a PDF into a .md file. Scans use OCR. Images come in a ZIP with the Markdown.',
  'tool.pdf-to-images.docTitle': 'PDF to PNG or JPG by Page Range and DPI · Local PDF',
  'tool.pdf-to-images.title': 'PDF to Images',
  'tool.pdf-to-images.lede':
    'Save selected PDF pages as PNG or JPG images at 96, 150 or 300 DPI. Download multiple pages in one ZIP.',
  'tool.word-to-pdf.title': 'Word to PDF',
  'tool.word-to-pdf.lede':
    'Convert Word (.docx) to a searchable PDF using the document’s page size, margins, headers and footers.',
  'tool.markdown-to-pdf.title': 'Markdown to PDF',
  'tool.markdown-to-pdf.lede':
    'Paste Markdown or drop a .md file with its images to create a searchable PDF with tables, code blocks and task lists.',
  'tool.images-to-pdf.title': 'Images to PDF',
  'tool.images-to-pdf.lede':
    'Combine JPG, PNG or WebP images into a single PDF, one per page. Reorder, rotate and choose the paper size.',
  'tool.word-to-pdf.hint':
    'Fonts are not embedded, so the file stays small; page size, margins, headers and footers follow the document. Text boxes and WordArt may come out differently.',
  'tool.markdown-to-pdf.hint':
    'Headings, lists, tables, code blocks, task lists, quotes and images are supported; paper and font size are under "More options".',
  'drop.title.word': 'Drop Word documents (.docx) here, or click to choose',
  'drop.title.markdown': 'Drop Markdown files here, or click to choose',
  'drop.title.images': 'Drop images here, or click to choose',
  'drop.hint.markdown':
    'Drop the images a .md refers to along with it\u00a0· or paste text with Ctrl+V',
  'drop.hint.images':
    'JPG, PNG, WebP, GIF and more\u00a0· kept in the order added, drag to rearrange',
  'drop.choose.word': 'Choose Word documents',
  'drop.choose.markdown': 'Choose Markdown files',
  'drop.choose.images': 'Choose images',
  'drop.more.word': 'Add more documents: drop them here, or click to choose',
  'drop.more.markdown': 'Add more files: drop them here, or click to choose',
  'drop.more.images': 'Add more images: drop them here, or click to choose',
  'drop.overlay.images': 'Drop to add the images',
  'drop.unsupported.one': '1 file was skipped because this tool does not take it',
  'drop.unsupported.other': '{count} files were skipped because this tool does not take them',
  'compose.count.one': '1 image selected',
  'compose.count.other': '{count} images selected',
  'compose.dragHint': 'Drag thumbnails to reorder; the order is the page order.',
  'compose.sortByName': 'Sort by name',
  'compose.reverse': 'Reverse',
  'compose.clear': 'Clear',
  'compose.rotate': 'Rotate 90°',
  'compose.moveLeft': 'Move earlier',
  'compose.moveRight': 'Move later',
  'compose.remove': 'Remove',
  'compose.pageSize': 'Page',
  'compose.pageSize.fit': 'Fit image',
  'compose.pageSize.a4': 'A4',
  'compose.pageSize.letter': 'Letter',
  'compose.orientation': 'Orientation',
  'compose.orientation.auto': 'Auto',
  'compose.orientation.portrait': 'Portrait',
  'compose.orientation.landscape': 'Landscape',
  'compose.margin': 'Margins',
  'compose.margin.none': 'None',
  'compose.margin.small': 'Narrow',
  'compose.margin.normal': 'Normal',
  'compose.quality': 'Image quality',
  'compose.quality.auto': 'Auto',
  'compose.quality.lossless': 'As is',
  'compose.quality.compact': 'Compact',
  'compose.quality.auto.hint':
    'Photos as JPEG, screenshots and diagrams lossless; JPEG originals are embedded without re-encoding.',
  'compose.quality.lossless.hint': 'Every image embedded losslessly; the file can get large.',
  'compose.quality.compact.hint':
    'Everything as JPEG, with images over about 4 megapixels (2000 × 2000) scaled down proportionally; the smallest file.',
  'compose.fileName': 'File name',
  'compose.generate': 'Create PDF',
  'compose.generating': 'Processing image {done} of {total}…',
  'compose.done': 'PDF created: {pages} pages ({size})',
  'compose.download': 'Download PDF',
  'compose.failed': 'Could not create the PDF: {detail}',
  'compose.cancel': 'Cancel',
  'topdf.queued': 'Queued',
  'topdf.stage.render': 'Laying out',
  'topdf.stage.layout': 'Paginating',
  'topdf.stage.images': 'Processing images',
  'topdf.stage.write': 'Writing the PDF',
  'topdf.done': 'Conversion finished',
  'topdf.failed': 'Conversion failed: {detail}',
  'topdf.cancelled': 'Cancelled',
  'topdf.download': 'Download PDF',
  'topdf.imagesSkipped.one': '1 image could not be embedded',
  'topdf.imagesSkipped.other': '{count} images could not be embedded',
  'topdf.unsupportedImages':
    '{formats} images are unsupported; replace them with PNG/JPEG in Word and retry',
  'topdf.charactersReplaced':
    '{count} rare characters or emoji were replaced with □; check against the original',
  'topdf.blockedContent': '{count} external or unsafe items blocked; add images from your device',
  'error.invalid-page-range':
    'The page range is invalid or selects no available pages. Adjust it and retry',
  'warning.scan-image-fallback':
    'Scanned regions on page {page} were kept as images; their text is not editable. Turn off “Keep images” and retry for text',
  'warning.scan-layout-review':
    'Page {page} uses a scanned text layer; charts and layout may not be reconstructed. Check against the original',
  'warning.scan-layout-review.ocr':
    'Page {page} comes from scanned-page OCR; charts and layout may not be reconstructed. Check against the original',
  'topdf.pastedName': 'Pasted Markdown',
  'topdf.assetsAdded.one': '1 image kept; it will be used when a .md file is converted',
  'topdf.assetsAdded.other': '{count} images kept; they will be used when a .md file is converted',
  'docpdf.page.label': 'Paper',
  'docpdf.page.a4': 'A4',
  'docpdf.page.letter': 'Letter',
  'docpdf.margin.label': 'Margins',
  'docpdf.margin.narrow': 'Narrow',
  'docpdf.margin.normal': 'Normal',
  'docpdf.margin.wide': 'Wide',
  'docpdf.fontSize.label': 'Body text size',
  'docpdf.cjk.label': 'CJK font',
  'docpdf.cjk.auto': 'Follow interface language',
  'docpdf.cjk.zh-CN': 'Simplified Chinese',
  'docpdf.cjk.zh-TW': 'Traditional Chinese',
  'docpdf.cjk.ja': 'Japanese',
  'docpdf.cjk.ko': 'Korean',
  'docpdf.cjk.hint':
    "Fonts are not embedded: Chinese, Japanese and Korean text is shown with the reader's own fonts, so pick the script to get the right glyph set.",
  'docpdf.word.hint': 'Paper size, margins, headers and footers follow the document.',
  'advanced.also.markdown': 'Also create Markdown',
  'advanced.also.docx': 'Also create Word',
  'seo.how.md.2':
    'Choose whether to extract images and detect tables in the additional options. Use OCR for scans.',
  'seo.how.md.3':
    'Download the .md or unzip the .markdown.zip. Keep the assets folder next to the file when you open it in a Markdown editor.',
  'seo.how.write.1': 'Paste Markdown text or drop the .md file together with its local images.',
  'seo.how.write.2':
    'Choose the paper size, margins and font size. Reconvert existing results after changing the settings.',
  'seo.how.write.3': 'Download the PDF and review the images, tables and long lines of code.',
  'seo.how.merge.1': 'Add photos, screenshots or scans. Each image becomes one page of the PDF.',
  'seo.how.merge.2':
    'Drag thumbnails into order, rotate any sideways images and choose image size, A4 or Letter.',
  'seo.how.merge.3': 'Check margins and quality, then create and download the combined PDF.',
  'seo.how.convert.2':
    'Choose JPG, PNG or WebP. Pick a background colour when converting transparent images to JPG.',
  'seo.how.resize.2':
    'Set a side length or percentage. For a fixed canvas, enter the pixel dimensions and choose crop or fit.',
  'seo.how.topdf.1':
    'Choose one or more Word documents in .docx format, or drag them onto the page.',
  'seo.how.topdf.2':
    'The browser lays out the document using its paper size, margins, headers and footers.',
  'seo.how.topdf.3': 'Download the PDF and check line breaks, page breaks and complex tables.',
  'topdf.error.invalid': 'The file is not a valid Word document (.docx), or it is damaged',
  'topdf.editor.toggle': 'Paste or type Markdown instead',
  'topdf.editor.resume': 'Continue editing your Markdown',
  'topdf.editor.title': 'Markdown content',
  'topdf.editor.collapse': 'Collapse editor',
  'topdf.editor.placeholder': '# Heading\n\nPaste or type Markdown here…',
  'topdf.editor.convert': 'Convert to PDF',
  'topdf.editor.clear': 'Clear',
  'features.vector.title': 'Vector PDF with real text',
  'features.vector.body':
    'Select, search and copy document text. The PDF reader supplies the fonts.',
  'features.markdown.title': 'Markdown with images',
  'features.markdown.body':
    'Export headings, lists and tables. Extracted pictures go into assets/ for local preview.',
  'features.word.title': 'Document layout',
  'features.word.body': 'Use the .docx page size and margins with tables, headers and footers.',
  'features.write.title': 'Code, tables and images',
  'features.write.body':
    'Include code blocks, task lists and local images. Choose the paper and font size.',
  'features.pages.title': 'One image per page',
  'features.pages.body':
    'Fit each page to its image or centre it on A4 or Letter without stretching.',
  'features.formats.title': 'JPG, PNG and WebP',
  'features.formats.body': 'Keep transparency with PNG and WebP or choose a background for JPG.',
  'features.sizing.title': 'Scale, crop or fit',
  'features.sizing.body':
    'Scale a batch proportionally or enter exact dimensions and crop or pad each image.',
  'features.compose.title': 'Reorder and rotate',
  'features.compose.body':
    'Drag thumbnails into page order, rotate individual photos and set margins.',
  'seo.faq.md.q1': 'Why do I sometimes get a ZIP instead of a .md file?',
  'seo.faq.md.a1':
    'Without extracted images you get a .md file. A .markdown.zip includes the Markdown, an assets/ folder for images and a manifest.json with source pages and positions. Keep them together after unzipping.',
  'seo.faq.md.q2': 'How are tables represented in Markdown?',
  'seo.faq.md.a2':
    'Regular tables use GitHub Flavoured Markdown. Tables with merged cells use HTML, so preview them in an editor that supports HTML.',
  'seo.faq.docx.q1': 'Can I use an older .doc file?',
  'seo.faq.docx.a1':
    'This tool reads .docx files. Open the .doc in Word or a compatible editor and save it as .docx first. Changing the extension alone will not convert it.',
  'seo.faq.docx.q2': 'Will page breaks match Word exactly?',
  'seo.faq.docx.a2':
    'The browser lays out the pages again. Fonts, text boxes, WordArt and complex tables can change line and page breaks. Compare the PDF with the original before printing.',
  'seo.faq.text.q1': 'Can I search and copy text in the PDF?',
  'seo.faq.text.a1':
    'Document text can be selected and searched. Words inside pictures remain part of the image. Fonts are not embedded, so their appearance can vary between PDF readers.',
  'seo.faq.write.q1': 'How do I include missing Markdown images?',
  'seo.faq.write.a1':
    'Drop the folder containing the .md and its images. If the link says images/a.png, keep that path. You can also add missing pictures and reconvert. Remote images are not fetched.',
  'seo.faq.write.q2': 'Can I paste Markdown without saving a file?',
  'seo.faq.write.a2':
    'Yes. Paste text into the editor, review your headings, lists, tables, code blocks and task lists, then choose the paper and font size and create the PDF.',
  'seo.faq.merge.q1': 'How do I control the page order?',
  'seo.faq.merge.a1':
    'Thumbnails set the page order. Sort by file name, reverse the list or drag individual images. Rotate a picture in 90° steps to correct its orientation.',
  'seo.faq.merge.q2': 'Will the text in scanned pictures be searchable?',
  'seo.faq.merge.a2':
    'Each page holds an image. This step does not run OCR. To extract the text, open the saved PDF in PDF to Word or PDF to Markdown and use OCR.',
  'seo.faq.merge.q3': 'How do I avoid white margins?',
  'seo.faq.merge.a3':
    'Choose Fit image and set margins to none. A4 and Letter centre the image without stretching it, so different proportions can leave blank space.',
  'seo.faq.convert.q1': 'Should I convert to JPG, PNG or WebP?',
  'seo.faq.convert.a1':
    'JPG works well for sharing photos. PNG suits screenshots, icons and fine lines. Try WebP for a smaller transparent image if the receiving app supports it.',
  'seo.faq.convert.q2': 'Can I scale a converted SVG without losing sharpness?',
  'seo.faq.convert.a2':
    'PNG, JPG and WebP have a fixed number of pixels. Keep the original SVG so you can render it again at a larger size when needed.',
  'seo.faq.resize.q1': 'How can I resize to exact dimensions without stretching?',
  'seo.faq.resize.a1':
    'Enter the width and height under Exact size. Crop to fill trims the edges around the centre. Fit inside keeps the whole image and adds margins where needed.',
  'seo.faq.resize.q2': 'Does setting 300 DPI add pixels?',
  'seo.faq.resize.a2':
    'No. DPI tags the print size of JPG and PNG files. WebP does not get this tag. Change the width, height or percentage to change the number of pixels.',
  'seo.faq.q6': 'How many PDF pages can I convert?',
  'seo.faq.a6':
    'Up to the first {limit} pages of each PDF are processed. Split longer documents into parts first, then check the page count in the conversion report.',

  'advanced.toggle': 'More options',
  'advanced.reset': 'Reset to defaults',

  'ocr.label': 'Scanned pages (OCR)',
  'ocr.auto': 'Automatic',
  'ocr.auto.hint': 'Only pages without a text layer are recognised; regular PDFs are untouched.',
  'ocr.off': 'Off',
  'ocr.off.hint': 'Scanned pages are not recognised and come out blank.',
  'ocr.force': 'Every page',
  'ocr.force.hint':
    'Recognises every page. Much slower; only useful when the text layer is broken.',
  'ocr.quality.label': 'Accuracy',
  'ocr.quality.fast': 'Standard',
  'ocr.quality.balanced': 'High',
  'ocr.quality.fast.hint': 'Small model (about 6 MB), fine for ordinary scans.',
  'ocr.quality.balanced.hint':
    'Larger model (about 30 MB), better for small print or blurry pages.',
  'ocr.language.label': 'Recognition language',
  'ocr.language.auto': 'Follow interface language',
  'ocr.language.zh': 'Simplified Chinese + English',
  'ocr.language.zh-Hant': 'Traditional Chinese + English',
  'ocr.language.en': 'English only',
  'ocr.language.ja': 'Japanese + English',
  'ocr.download.hint':
    'The first scanned page downloads the recognition components (about {size}); they are then kept in the browser and work offline. Download only, never upload.',
  'ocr.japaneseNeedsSmall':
    'Standard accuracy does not cover Japanese; switched to high accuracy automatically.',
  'ocr.cache.status': 'Recognition model stored: {size}',
  'ocr.cache.clear': 'Clear',
  'ocr.unavailable':
    'This browser lacks WebAssembly SIMD, which scanned-page recognition needs. OCR is disabled; regular PDFs still convert.',

  'content.label': 'Content',
  'content.editable': 'Keep layout',
  'content.editable.hint': 'Recognises headings, paragraphs, lists, tables and images.',
  'content.plain': 'Text only',
  'content.plain.hint': 'Plain text in reading order; the safest choice for complex layouts.',

  'layout.label': 'Layout details',
  'layout.columns': 'Detect multiple columns',
  'layout.tables': 'Detect ruled tables',
  'layout.images': 'Keep images',
  'layout.headerFooter': 'Detect headers and footers',
  'layout.keepHeaderFooter': 'Write them as Word headers/footers',

  'queue.title': 'Queue ({count})',
  'queue.downloadAll': 'Download all as zip ({count})',
  'queue.clear': 'Clear list',

  'job.cancel': 'Cancel',
  'job.retry': 'Retry',
  'job.remove': 'Remove',
  'job.download.docx': 'Download Word',
  'job.download.markdown': 'Download Markdown',
  'job.download.markdown-bundle': 'Download Markdown bundle',
  'job.report.show': 'Show conversion report',
  'job.report.hide': 'Hide conversion report',
  'job.password.label': 'This PDF is password protected',
  'job.password.placeholder': 'Enter the password and retry',
  'job.password.submit': 'Unlock and convert',

  'stage.queued': 'Queued',
  'stage.loading': 'Opening PDF',
  'stage.extracting': 'Reading',
  'stage.ocr-model': 'Preparing OCR',
  'stage.ocr': 'Recognising',
  'stage.analyzing': 'Analysing layout',
  'stage.writing': 'Writing',
  'stage.completed': 'Done',
  'stage.failed': 'Failed',
  'stage.cancelled': 'Cancelled',

  'progress.queued': 'Waiting in queue',
  'progress.loading': 'Opening the PDF…',
  'progress.extracting': 'Reading page {page} of {total}',
  'progress.ocr-model-download': 'Preparing recognition model {loaded} / {total}',
  'progress.ocr-model-init': 'Starting the recognition engine',
  'progress.ocr-model-ready': 'Recognition engine ready',
  'progress.ocr': 'Page {page} is a scan, recognising text…',
  'progress.analyzing': 'Analysing the layout…',
  'progress.writing-docx': 'Writing the Word file…',
  'progress.writing-markdown': 'Writing Markdown…',
  'progress.completed': 'Conversion finished',
  'progress.failed': 'Conversion failed',
  'progress.cancelled': 'Cancelled',

  'error.cancelled': 'Conversion cancelled',
  'error.password-required': 'This PDF needs a password to open',
  'error.password-incorrect': 'Wrong password',
  'error.invalid-pdf': 'Not a valid PDF, or the file is damaged',
  'error.unknown': 'Conversion failed: {detail}',
  'error.read-file': 'Could not read the file',

  'report.pages': 'Pages',
  'report.characters': 'Characters',
  'report.tables': 'Tables',
  'report.images': 'Images',
  'report.ocrPages': 'OCR pages',
  'report.ocrEngine': 'OCR engine',
  'report.duration': 'Time',
  'report.warnings': '{count} notes worth checking',
  'report.more': '… {count} more omitted',
  'report.pageDetails': 'Per-page details',
  'report.col.page': 'Page',
  'report.col.confidence': 'Confidence',
  'report.col.columns': 'Columns',
  'report.col.paragraphs': 'Paragraphs',
  'report.col.headings': 'Headings',
  'report.col.lists': 'Lists',
  'report.col.tables': 'Tables',
  'report.col.images': 'Images',
  'report.col.characters': 'Characters',

  'warning.encrypted-pdf': 'The file is encrypted',
  'warning.page-extract-failed': 'Page {page} could not be parsed and was skipped: {reason}',
  'warning.page-render-failed':
    'Page {page} could not be rendered; images and OCR are unavailable: {reason}',
  'warning.page-render-downscaled':
    'Page {page} is very large; render scale reduced from {from}× to {to}×',
  'warning.image-extract-failed': 'An image on page {page} could not be extracted: {reason}',
  'warning.operator-list-failed':
    'Vector data on page {page} could not be read; tables and images may be missing: {reason}',
  'warning.low-confidence-reading-order':
    'Column detection on page {page} is uncertain ({columns} columns); please check the reading order',
  'warning.low-confidence-table':
    'A table on page {page} has incomplete rules ({percent}% complete); rows and columns may be off',
  'warning.table-dropped': 'A low-confidence table on page {page} was not written',
  'warning.ocr-applied': 'Text on page {page} comes from OCR and may contain recognition errors',
  'warning.ocr-failed': 'OCR failed on page {page}: {reason}',
  'warning.ocr-skipped': 'Page {page} needed OCR but could not be rendered; skipped',
  'warning.ocr-sparse-kept-image':
    'Only {count} characters were recognised on page {page}; treated as a figure and kept as an image',
  'warning.ocr-model-unverified':
    'Model {model} does not match the built-in checksum (upstream may have updated it); used anyway',
  'warning.markdown-table-html':
    'A table with merged cells cannot be expressed in Markdown; embedded as an HTML table instead',
  'warning.rotated-text-flattened':
    'Page {page} has {count} rotated text runs; written as ordinary paragraphs',
  'warning.vertical-text-flattened': 'Page {page} has vertical text; written horizontally',
  'warning.font-substituted': 'Font {from} replaced with {to}',
  'warning.page-limit-exceeded':
    'The document has {total} pages; only the first {limit} were converted',
  'warning.page-size-clamped':
    'Page {page} exceeds the Word page-size limit (a tall image); laid out on A4 pages instead',
  'warning.scan-page-resized':
    'Page {page} is a scan of unusual size (an oversized scan or a phone screenshot); scaled to A4 proportions so the text is a normal size',
  'warning.no-text-found': 'No text was found on page {page}',

  'meta.imageAlt': 'Local PDF with nine browser tools for PDFs and images',
  'meta.description':
    'Convert PDFs to editable Word documents (.docx) for free. Recover paragraphs, tables and images, with automatic OCR for scanned pages. No file uploads.',
  'meta.suffix': 'Free to use, with no file uploads.',
  'seo.how.title': 'How it works',
  'seo.how.1': 'Drop a PDF onto the page, paste it with Ctrl+V, or try the sample file first.',
  'seo.how.2':
    'The browser extracts text, rebuilds paragraphs and tables, and uses OCR on scanned pages when needed.',
  'seo.how.3':
    'Download the .docx and open it in Word. Check the pages flagged in the conversion report.',
  'seo.why.title': 'Why convert locally',
  'seo.why.body':
    'Your browser reads the document and creates the output on your device. You can check the network panel while converting a contract, report or notebook to see which resources are downloaded.',
  'seo.faq.title': 'Frequently asked questions',
  'seo.faq.q1': 'Is it really free?',
  'seo.faq.a1':
    'Yes. Local PDF is open source under the MIT licence. No sign-up is required and no watermark is added. The file size you can handle depends on your browser and device memory.',
  'seo.faq.q2': 'Does it upload my file?',
  'seo.faq.a2':
    'No. Files are processed locally. Your browser may download code or fonts the first time you use a feature. Those requests do not include your document.',
  'seo.faq.q3': 'Can it convert scanned PDFs?',
  'seo.faq.a3':
    'Yes. Pages without a text layer use PaddleOCR by default. The browser downloads the OCR components on first use and runs them locally. Proofread blurry or skewed scans.',
  'seo.faq.q4': 'How faithful is the Word output?',
  'seo.faq.a4':
    'The converter reconstructs paragraphs, headings, lists, ruled tables, pictures, headers and footers. Font differences can shift line and page breaks. Check complex columns against the original.',
  'seo.faq.q5': 'Which browsers are supported?',
  'seo.faq.a5':
    'Use a recent Chrome, Edge or Firefox, or Safari 16.4 or later. Try small files on a phone and use a computer with more memory for larger documents.',

  'footer.license': 'MIT licence',

  'compat.unsupported.title': 'This browser cannot run the converter',
  'compat.unsupported.body':
    'Conversion needs Web Workers, WebAssembly and OffscreenCanvas, and this browser is missing one of them. Please use a recent Chrome, Edge, Firefox or Safari (16.4 or later).',
  'compat.mobile.copy': 'Copy link',
  'compat.mobile.copied': 'Copied',
  'compat.mobile.dismiss': 'Dismiss phone memory notice',
  'compat.lowMemory':
    'This device has little memory; large files may fail. Convert one file at a time.',

  'features.label': 'Why Local PDF',
  'features.local.title': 'Files never leave your computer',
  'features.local.body':
    'Your browser reads and converts files on this device without uploading them.',
  'features.editable.title': 'Real, editable Word',
  'features.editable.body':
    'Paragraphs, headings, lists, tables, images and headers/footers are rebuilt, not pasted in as page screenshots.',
  'features.ocr.title': 'Scans recognised automatically',
  'features.ocr.body':
    'Pages without a text layer go through OCR, covering Chinese, English, Japanese and 50+ other languages.',
  'features.free.title': 'Free and open source',
  'features.free.body': 'MIT licence. No account, no limits, no watermark.',

  'job.elapsed': 'Elapsed {time}',
  'job.duration': 'Took {time}',
  'job.eta.underMinute': 'Under a minute left',
  'job.eta.minutes': 'About {count} min left',
  'job.eta.hours': 'About {hours} h {minutes} min left',
  'job.large.size':
    'Large file ({size}): this will take a while. Keep this page open; you can switch tabs and watch the progress in the title bar.',
  'job.large.pages':
    'This file has {pages} pages ({size}): this will take a while. Keep this page open; you can switch tabs and watch the progress in the title bar.',
  'job.large.ocr':
    'This is a scan, so every page is recognised one by one, which is much slower than a regular PDF; speed depends on your computer.',
  'job.pageLimit': 'The document has {total} pages; only the first {limit} are converted.',
  'job.retryPlain': 'Retry with "Text only"',

  'error.out-of-memory': 'The browser ran out of memory and the conversion stopped',
  'error.worker-crashed': 'The conversion process quit unexpectedly, most likely out of memory',
  'error.memory.hint':
    'Things to try: close other tabs and retry; switch to "Text only" so images are not kept; or split the PDF into parts and convert them separately.',
  'warning.image-budget-exceeded':
    'Images reached the {limit} limit; none are kept from page {page} onwards',
  'summary.imageBudget': 'Images over the {limit} limit; none kept from page {page}',
  'warning.scan-text-layer':
    '{count} pages are scans with their own text layer; the text was used and the full-page scan images were not kept',

  'app.skip': 'Skip to content',
  'app.titleDone': '✅ Done',
  'drop.switched': 'Switched to {tool}',
  'drop.sample.markdown': 'No file at hand? Fill in a Markdown sample',
  'queue.zipping': 'Packing…',
  'queue.zipFailed': 'Could not pack the files; please download them one by one',
  'job.copy': 'Copy Markdown',
  'job.copied': 'Copied to the clipboard',
  'job.copyFailed': 'Could not copy; please download the file instead',
  'topdf.editor.sample': 'Insert sample',
  'topdf.editor.sampleText':
    '# Sample document\n\nThis is a bit of **Markdown**; in the PDF the text stays selectable and searchable.\n\n## Lists\n\n- A bullet\n- Another one\n  1. A nested numbered step\n  2. The second step\n\n## Tasks\n\n- [x] Done\n- [ ] To do\n\n## Table\n\n| Item | Qty | Note |\n| --- | ---: | --- |\n| Apples | 3 | red |\n| Oranges | 12 | sweet |\n\n## Code\n\n```js\nconsole.log("Hello, Local PDF");\n```\n\n> Quote: the file never leaves your computer.\n\n[Learn more](https://localpdfconverter.com)\n',
  'images.range.label': 'Page range',
  'images.range.placeholder': 'All pages',
  'images.range.hint':
    'Leave empty for every page. For example 1-3, 5, 8- means pages 1 to 3, page 5, and page 8 to the end.',
  'images.range.invalid': 'Invalid page range. Write it like 1-3, 5, 8- before converting.',
  'summary.pageRange': 'Pages {range}',
  'nav.imageTools': 'Image tools',
  'nav.compress': 'Compress',
  'nav.convert': 'Convert',
  'nav.resize': 'Resize',
  'tool.compress-images.title': 'Compress images',
  'tool.compress-images.lede':
    'Compress JPG, PNG and WebP images in batches. Adjust quality or set a target size in KB per image.',
  'tool.convert-images.title': 'Convert images',
  'tool.convert-images.lede':
    'Batch convert PNG, WebP, still GIF, BMP, AVIF or SVG to JPG, PNG or WebP. Choose a background colour for JPG.',
  'tool.resize-images.title': 'Resize images',
  'tool.resize-images.lede':
    'Resize images in bulk by width, height, long side or percentage. Crop or pad to exact pixel dimensions.',
  'drop.title.imageTools': 'Drop images or a folder here, or click to choose',
  'drop.hint.imageTools':
    'JPG, PNG, WebP, GIF, BMP, AVIF, SVG\u00a0· choose as many as you like\u00a0· images never leave this computer',
  'drop.folder': 'Choose a folder',
  'drop.folder.long': 'or choose a whole folder',
  'compat.mobile.banner':
    'Large files and scans can exceed phone memory. For those, open this page on a computer.',
  'compose.itemFailed':
    'Image {index} ({name}) could not be read. Remove it or convert it to PNG / JPG and try again.',
  'img.settings': 'Processing settings',
  'img.count.one': '1 image selected',
  'img.count.other': '{count} images selected',
  'img.listHint':
    'Click a thumbnail to compare with the original. Changing a setting reprocesses everything automatically.',
  'img.output.label': 'Format',
  'img.output.keep': 'Original',
  'img.output.jpeg': 'JPG',
  'img.output.png': 'PNG',
  'img.output.webp': 'WebP',
  'img.output.keep.hint':
    'Each image keeps its format; GIF, BMP, AVIF and others that cannot be written back become PNG or JPG.',
  'img.output.jpeg.hint':
    'JPG is small and opens everywhere, ideal for photos; it has no transparency, so transparent areas get the background colour.',
  'img.output.png.hint':
    'PNG suits screenshots, icons and anything transparent, with lossless or reduced-colour compression.',
  'img.output.webp.hint':
    'WebP is smaller than both JPG and PNG and keeps transparency; a few older apps cannot open it.',
  'img.quality.label': 'Quality',
  'img.quality.high': 'High',
  'img.quality.standard': 'Standard',
  'img.quality.small': 'Smallest',
  'img.quality.high.hint': 'High: JPG / WebP quality 90; PNG lossless.',
  'img.quality.standard.hint':
    'Standard: JPG / WebP quality 80, practically indistinguishable; PNG reduced to 256 colours.',
  'img.quality.small.hint':
    'Smallest: JPG / WebP quality 65; PNG reduced to 64 colours, gradients may look grainy.',
  'img.quality.target':
    'Quality is picked automatically to meet the size limit; if that is not enough, the image is scaled down (1 MB = 1024 KB).',
  'img.target.value': 'Size limit per image (KB)',
  'img.resize.label': 'Dimensions',
  'img.resize.long': 'Long side',
  'img.resize.width': 'Width',
  'img.resize.height': 'Height',
  'img.resize.percent': 'Percentage',
  'img.resize.exact': 'Exact size',
  'img.resize.long.hint':
    'Landscape and portrait images shrink by their longer side, keeping proportions; smaller images are not enlarged.',
  'img.resize.width.hint':
    'Shrinks to this width and the height follows; narrower images are not enlarged.',
  'img.resize.height.hint':
    'Shrinks to this height and the width follows; shorter images are not enlarged.',
  'img.resize.percent.hint': 'Width and height shrink by the same percentage.',
  'img.resize.exactWidth': 'Width (pixels)',
  'img.resize.exactHeight': 'Height (pixels)',
  'img.fit.cover': 'Crop to fill',
  'img.fit.contain': 'Fit inside',
  'img.fit.cover.hint':
    'Scales proportionally to cover this size and trims the overflow around the centre.',
  'img.fit.contain.hint':
    'Scales proportionally to fit within this size; the margins stay transparent (filled with white for JPG).',
  'img.dpi.label': 'DPI',
  'img.dpi.none': 'Unset',
  'img.dpi.hint':
    'DPI only tags the print size and does not change pixels; it applies to JPG and PNG, not WebP.',
  'img.startMore.one': 'Process 1 more',
  'img.startMore.other': 'Process {count} more',
  'img.processing': 'Processing… {done} of {total} done',
  'img.status.ready': 'Ready',
  'img.status.queued': 'Waiting',
  'img.status.processing': 'Processing',
  'img.status.kept': 'Kept original',
  'img.status.skipped': 'Skipped',
  'img.status.failed': 'Failed',
  'img.note.format': 'Saved as {format}',
  'img.note.alpha': 'Transparent areas filled',
  'img.note.limited': 'Too large, scaled down to {width} × {height}',
  'img.note.shrunk': 'Scaled down to {width} × {height} to meet the size limit',
  'img.note.missed': 'Could not get under {size}; this is the smallest result possible',
  'img.note.dpi': 'WebP cannot carry a DPI tag',
  'img.note.palette': 'Reduced to {colors} colours',
  'img.note.larger': 'Larger than the original',
  'img.error.animated':
    'Animated images are not supported yet and were skipped (only the first frame would survive)',
  'img.error.heic':
    'This browser cannot read HEIC. Open this page in Safari, or set iPhone Settings › Camera › Formats to “Most Compatible”',
  'img.error.decode': 'This browser cannot read this {format} image; the file may be damaged',
  'img.error.memory': 'Not enough memory to process this image; close other tabs and retry',
  'img.error.encode': 'Could not create the image',
  'img.error.unknown': 'Processing failed: {detail}',
  'img.compare': 'Compare',
  'img.compare.open': 'Compare the original and the result of {name}',
  'img.compare.original': 'Original',
  'img.compare.result': 'Result',
  'img.compare.actual': 'Actual pixels',
  'img.compare.close': 'Close',
  'img.compare.slider': 'Drag to compare the original and the result',
  'img.compare.hint':
    'Drag the divider (or use the arrow keys) to compare; tick “Actual pixels” to inspect detail.',
  'img.download': 'Download',
  'img.download.named': 'Download {name}',
  'img.downloadAll': 'Download all ({count})',
  'img.remove': 'Remove {name}',
  'img.summary.done': '{count} done: {before} → {after}',
  'img.saved': '{percent}% smaller',
  'img.grew': '{percent}% larger',
  'features.shrink.title': 'Quality or size target',
  'features.shrink.body':
    'Adjust JPG and WebP quality, reduce PNG colours while keeping transparency or set a target size.',
  'features.batch.title': 'Whole batches at once',
  'features.batch.body':
    'Drop hundreds of images or a whole folder to process them in one batch and download a single zip that mirrors your folders.',
  'seo.how.image.1':
    'Drop images or a whole folder onto the page, or paste a screenshot with Ctrl+V.',
  'seo.how.image.2':
    'Choose a quality level or a target size per image. Check the resulting dimensions and file sizes.',
  'seo.how.image.3':
    'Click a thumbnail to compare with the original, then download images one by one or all together as a zip.',
  'seo.why.image':
    'Your browser reads, processes and saves the pictures on your device. Photos and screenshots stay local. You can check the requests in the browser’s network panel.',
  'seo.faq.image.q1': 'Are my images uploaded?',
  'seo.faq.image.a1':
    'No. Your browser processes the selected pictures locally. The image files stay on your device.',
  'seo.faq.image.q2': 'Does PNG transparency survive?',
  'seo.faq.image.a2':
    'Yes. PNG and WebP output keep transparency. JPG has no transparency, so transparent areas are filled with white by default (or a colour of your choice in Convert images).',
  'seo.faq.image.q3': 'Why do some images say “Kept original”?',
  'seo.faq.image.a3':
    'If re-compressing does not make an image smaller, which is common for already optimised files, you get the original file back, so nothing ever grows. To go smaller, reduce the dimensions or quality, or save as WebP or JPG.',
  'seo.faq.image.q4': 'Can I compress to a specific size, such as under 200 KB?',
  'seo.faq.image.a4':
    'Select Size limit and enter 200 KB. The tool adjusts compression and can reduce the pixel dimensions proportionally. Very small targets may still be exceeded, so check the result.',
  'seo.faq.image.q5': 'What happens to photo orientation and location data?',
  'seo.faq.image.a5':
    'Photos are first turned upright according to how they were taken. Re-encoded images carry no EXIF, so location, camera model and similar details are removed; only images marked “Kept original” stay untouched.',
  'seo.faq.image.q6': 'Are HEIC and animated images supported?',
  'seo.faq.image.a6':
    'HEIC support depends on the browser. iPhone may convert photos to JPG when selected. Detected animated GIF, APNG and WebP files are skipped to avoid saving only the first frame.',
  'img.note.unchanged': 'Already matches the settings, kept as is',
  'img.note.withinTarget': 'Already under {size}, kept as is',
  'img.note.notSmaller': 'Re-compressing would not make it smaller, kept as is',
  'img.note.svg': 'SVG rendered at {width} × {height}',
  'img.note.svgResize': 'use Resize images for a larger version',
  'img.status.done': 'Done',
  'img.quality.custom': 'Size limit',
  'img.convert.label': 'Convert to',
  'img.fill.label': 'Transparent areas',
  'img.stop': 'Stop',
  'compose.settings': 'PDF page settings',
  'compose.pageSize.fit.hint':
    'Each page matches its image, with no white border; good for screenshots and long images.',
  'compose.pageSize.a4.hint':
    'Every page is A4 and each image is scaled to fit and centred; landscape images turn the page sideways.',
  'compose.pageSize.letter.hint':
    'Every page is Letter and each image is scaled to fit and centred; landscape images turn the page sideways.',
  'job.reconvert': 'Reconvert with new settings',
  'job.remove.named': 'Remove {name}',
  'job.retry.named': 'Retry {name}',
  'compose.moveLeft.named': 'Move image {index} ({name}) earlier',
  'compose.moveRight.named': 'Move image {index} ({name}) later',
  'compose.rotate.named': 'Rotate image {index} ({name}) 90°',
  'compose.remove.named': 'Remove image {index} ({name})',
  'topdf.assetsCount.one': '1 referenced image loaded; it will be embedded when converting .md',
  'topdf.assetsCount.other':
    '{count} referenced images loaded; they will be embedded when converting .md',
  'topdf.assetsClear': 'Clear images',
  'img.fit.label': 'Fit mode',
  'img.summary.doneSimple': '{count} done ({size} total)',
  'img.summary.svg.one': 'plus 1 SVG ({size})',
  'img.summary.svg.other': 'plus {count} SVGs ({size})',
  'img.summary.failed.one': '1 failed',
  'img.summary.failed.other': '{count} failed',
  'img.summary.skipped.one': '1 skipped',
  'img.summary.skipped.other': '{count} skipped',
  'compat.mobile.copyFailed': 'Could not copy automatically; select and copy the link above',
  'features.pdfImages.title': 'Crisp PNG or compact JPEG',
  'features.pdfImages.body':
    'Pick 96, 150 or 300 DPI for screen sharing, documents or printing; every page is rendered sharply as an image.',
  'features.pdfRange.title': 'Pick pages, download as zip',
  'features.pdfRange.body':
    'Export every page or only a range such as 1-3, 5, 8-; a single page downloads directly and multiple pages are packed into one zip.',
  'seo.how.pdfImages.1':
    'Drop a PDF onto the page, paste it with Ctrl+V, or try the sample file first.',
  'seo.how.pdfImages.2':
    'Pick PNG or JPEG, resolution (96 / 150 / 300 DPI) and an optional page range; every page is rendered right inside your browser.',
  'seo.how.pdfImages.3':
    'Download the image directly for a single page, or grab all exported pages together in one zip file.',
  'seo.why.pdfImages':
    'Each page is rendered to PNG or JPG in your browser. You can export an invoice, a contract or a slide deck without uploading the PDF.',
  'seo.faq.pdfImages.q1': 'Is it really free?',
  'seo.faq.pdfImages.a1':
    'Yes, with no account or watermark. You can select from the first {limit} pages of each PDF. Export large files in batches to save memory.',
  'seo.faq.pdfImages.q2': 'Does it upload my PDF?',
  'seo.faq.pdfImages.a2':
    'No. Your browser renders pages locally. It may download fonts or decoders, but the PDF stays on your device.',
  'seo.faq.pdfImages.q3': 'Should I choose PNG or JPEG?',
  'seo.faq.pdfImages.a3':
    'PNG is lossless, so text, tables and sharp lines stay crisp with no compression artefacts, though files are larger. JPEG is much smaller and works well for scans, photos and slides where a slight softening of text edges is fine.',
  'seo.faq.pdfImages.q4': 'Which resolution (96, 150 or 300 DPI) should I pick?',
  'seo.faq.pdfImages.a4':
    '96 DPI is compact and enough for quick previews on screen; 150 DPI balances sharpness and file size for most uses; 300 DPI gives print-grade detail (about 2480 × 3508 pixels for A4) with larger files and longer rendering time.',
  'seo.faq.pdfImages.q5':
    'Can I export only specific pages, and how are multiple pages downloaded?',
  'seo.faq.pdfImages.a5':
    'Yes. Enter a page range under “More options” such as 1-3, 5, 8- to export only those pages, or leave it blank for all pages. Exporting 1 page downloads the image file directly; exporting multiple pages packs them into a single zip file.',
  'seo.faq.pdfImages.q6': 'Does it work with scanned or password-protected PDFs?',
  'seo.faq.pdfImages.a6':
    'Yes. Scanned pages are rendered directly as images without running OCR, and password-protected PDFs will prompt for the opening password locally in your browser. Recent Chrome, Edge, Firefox and Safari 16.4 or later on a computer are recommended.',
};
