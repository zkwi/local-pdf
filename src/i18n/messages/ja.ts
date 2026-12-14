import type { Messages } from './zh-CN.ts';

export const ja: Messages = {
  'app.title': 'Local PDF',
  'app.loading': 'ツールを読み込んでいます。時間がかかる場合は再読み込みしてください。',
  'app.noScript': 'ファイルを変換するには JavaScript を有効にして再読み込みしてください。',
  'app.tagline': 'PDF は端末から出ません。変換はすべてブラウザ内で行われ、アップロードはしません。',
  'app.badgeLocal': 'ローカル変換',
  'app.badgeLocalTitle': 'ファイルはブラウザ内で処理されます。アップロードは不要です',
  'app.language': '表示言語',
  'app.docTitle': 'PDF を Word（DOCX）に変換、スキャン画像の OCR にも対応 · Local PDF',

  'drop.title': 'PDF をここにドロップ、またはクリックして選択',
  'drop.hint': '複数ファイル対応\u00a0· ファイルはこのパソコンから出ません',

  'drop.choose': 'PDF ファイルを選択',
  'drop.overlay': 'ドロップして変換を開始',
  'drop.rejected.one': 'PDF ではないファイル 1 件を無視しました',
  'drop.rejected.other': 'PDF ではないファイル {count} 件を無視しました',

  'summary.pages.one': '1 ページ',
  'summary.pages.other': '{count} ページ',
  'summary.characters.one': '1 文字',
  'summary.characters.other': '{count} 文字',
  'summary.tables.one': '表 1 件',
  'summary.tables.other': '表 {count} 件',
  'summary.images.one': '画像 1 件',
  'summary.images.other': '画像 {count} 件',
  'summary.ocrPages.one': 'OCR 1 ページ',
  'summary.ocrPages.other': 'OCR {count} ページ',
  'summary.lowConfidence.one': '要確認 1 ページ',
  'summary.lowConfidence.other': '要確認 {count} ページ',
  'app.github': 'GitHub リポジトリ',
  'drop.more': 'PDF を追加：ここにドロップするか、クリックして選択',
  'drop.paste': 'Ctrl+V でファイルを貼り付けることもできます',
  'drop.sample': '手元にファイルがなければサンプル PDF をお試しください',
  'drop.sampleFailed': 'サンプルを読み込めませんでした。しばらくしてからお試しください',
  'footer.source': 'ソースコード',
  'footer.issues': '問題を報告',
  'footer.version': 'バージョン {version}',
  'footer.builtWith': 'pdf.js · docx.js · PaddleOCR.js · remark で構築',
  'feedback.report': 'この問題を報告',
  'feedback.quality': '結果がおかしい？報告する',
  'feedback.hint':
    'GitHub の報告フォームを開きます。バージョン、ブラウザ、エラー情報は自動で入りますが、ファイルは含まれません。',

  'output.label': '変換先',
  'output.docx': 'Word',
  'output.markdown': 'Markdown',
  'output.both': '両方',
  'output.docx.hint': '段落・表・画像・ヘッダーとフッターを保持した .docx を作成します。',
  'output.markdown.hint': '.md を作成します。画像がある場合は画像と一緒に zip にまとめます。',
  'output.both.hint': '同じ認識結果から Word と Markdown の両方を作成します。',
  'output.images': '画像',
  'output.images.hint':
    '各ページを 1 枚の画像にします。複数ページは zip にまとめます。形式、解像度、ページ範囲は「詳細オプション」で選べます。',

  'images.label': '画像の出力',
  'images.format.label': '形式',
  'images.format.png.hint': 'PNG は可逆で、文字や線が最もくっきりしますが、ファイルは大きめです。',
  'images.format.jpeg.hint': 'JPEG は軽く、スキャンや写真向きです。文字の輪郭はやや甘くなります。',
  'images.dpi.label': '解像度',
  'images.dpi.96.hint': '画面で見るには十分で、ファイルが最も小さくなります。',
  'images.dpi.150.hint': '鮮明さとサイズのバランスがよく、たいていの用途に向きます。',
  'images.dpi.300.hint': '印刷品質です。ファイルが大きく、変換にも時間がかかります。',
  'images.size.hint': 'A4 ページはおよそ {width} × {height} ピクセルになります。',
  'job.download.image': '画像をダウンロード',
  'job.download.image-bundle': '画像一式をダウンロード',
  'stage.rendering': '描画中',
  'progress.rendering': '{total} ページ中 {page} ページ目を描画しています',
  'progress.writing-images': '画像をまとめています…',

  'nav.label': 'ツール',
  'nav.fromPdf': 'PDF から',
  'nav.toPdf': 'PDF へ',
  'nav.word': 'Word',
  'nav.markdown': 'Markdown',
  'nav.images': '画像',
  'nav.activity.saved': '{tool}、{count} 件を保持',
  'nav.activity.busy': '{tool}、{count} 件を処理中',
  'tool.docTitle': 'ブラウザで{tool} · Local PDF',
  'tool.pdf-to-word.title': 'PDF → Word',
  'tool.pdf-to-word.lede':
    'PDF を編集できる Word 文書に変換。段落、表、画像を復元し、スキャンしたページは自動で文字認識します。',
  'tool.pdf-to-markdown.docTitle': 'PDF を Markdown（.md）に変換、画像と表にも対応 · Local PDF',
  'tool.pdf-to-markdown.title': 'PDF → Markdown',
  'tool.pdf-to-markdown.lede':
    'PDF の見出し、リスト、表を .md に変換。スキャンしたページには OCR を使い、画像がある場合は Markdown と一緒に ZIP にまとめます。',
  'tool.pdf-to-images.docTitle': 'PDF を PNG・JPG 画像に変換、ページと解像度を選択 · Local PDF',
  'tool.pdf-to-images.title': 'PDF → 画像',
  'tool.pdf-to-images.lede':
    'ページ範囲と解像度を選び、PDF を 1 ページずつ PNG または JPG で保存。複数ページは ZIP にまとめます。',
  'tool.word-to-pdf.title': 'Word → PDF',
  'tool.word-to-pdf.lede':
    'Word（.docx）の用紙設定、余白、ヘッダーとフッターを引き継ぎ、文字を選択・検索できる PDF に変換します。',
  'tool.markdown-to-pdf.title': 'Markdown → PDF',
  'tool.markdown-to-pdf.lede':
    'Markdown を貼り付けるか、.md と画像をまとめて追加。表、コードブロック、タスクリストを含む検索可能な PDF を作成します。',
  'tool.images-to-pdf.title': '画像 → PDF',
  'tool.images-to-pdf.lede':
    '複数の JPG、PNG、WebP 画像を 1 枚ずつページにして PDF にまとめます。並べ替え、回転、用紙サイズの変更ができます。',
  'tool.word-to-pdf.hint':
    'フォントは埋め込まないのでファイルは小さくなります。用紙サイズ・余白・ヘッダーとフッターは文書の設定に従います。テキストボックスやワードアートは崩れることがあります。',
  'tool.markdown-to-pdf.hint':
    '見出し・リスト・表・コードブロック・タスクリスト・引用・画像に対応。用紙と文字サイズは「詳細オプション」で選べます。',
  'drop.title.word': 'Word 文書（.docx）をここにドロップ、またはクリックして選択',
  'drop.title.markdown': 'Markdown ファイルをここにドロップ、またはクリックして選択',
  'drop.title.images': '画像をここにドロップ、またはクリックして選択',
  'drop.hint.markdown':
    '.md が参照する画像も一緒にドロップできます\u00a0· Ctrl+V でテキストの貼り付けも可',
  'drop.hint.images':
    'JPG、PNG、WebP、GIF など\u00a0· 追加した順に並び、あとからドラッグで並べ替えできます',
  'drop.choose.word': 'Word 文書を選択',
  'drop.choose.markdown': 'Markdown ファイルを選択',
  'drop.choose.images': '画像を選択',
  'drop.more.word': '文書を追加：ここにドロップするか、クリックして選択',
  'drop.more.markdown': 'ファイルを追加：ここにドロップするか、クリックして選択',
  'drop.more.images': '画像を追加：ここにドロップするか、クリックして選択',
  'drop.overlay.images': 'ドロップして画像を追加',
  'drop.unsupported.one': 'このツールで扱えないファイル 1 件を無視しました',
  'drop.unsupported.other': 'このツールで扱えないファイル {count} 件を無視しました',
  'compose.count.one': '画像 1 枚を選択中',
  'compose.count.other': '画像 {count} 枚を選択中',
  'compose.dragHint': 'サムネイルをドラッグして並べ替えます。並び順がページ順になります。',
  'compose.sortByName': 'ファイル名で並べ替え',
  'compose.reverse': '逆順',
  'compose.clear': 'すべて削除',
  'compose.rotate': '90° 回転',
  'compose.moveLeft': '前へ',
  'compose.moveRight': '後ろへ',
  'compose.remove': '削除',
  'compose.pageSize': 'ページ',
  'compose.pageSize.fit': '画像に合わせる',
  'compose.pageSize.a4': 'A4',
  'compose.pageSize.letter': 'Letter',
  'compose.orientation': '向き',
  'compose.orientation.auto': '自動',
  'compose.orientation.portrait': '縦',
  'compose.orientation.landscape': '横',
  'compose.margin': '余白',
  'compose.margin.none': 'なし',
  'compose.margin.small': '狭い',
  'compose.margin.normal': '標準',
  'compose.quality': '画質',
  'compose.quality.auto': '自動',
  'compose.quality.lossless': 'そのまま',
  'compose.quality.compact': '圧縮',
  'compose.quality.auto.hint':
    '写真は JPEG、スクリーンショットや図表は可逆で保持します。JPEG の原本は再エンコードせずに埋め込みます。',
  'compose.quality.lossless.hint':
    'すべての画像を可逆で埋め込みます。ファイルが大きくなることがあります。',
  'compose.quality.compact.hint':
    'すべて JPEG にし、約 400 万画素（2000×2000 相当）を超える画像は縦横比を保って縮小します。ファイルが最も小さくなります。',
  'compose.fileName': 'ファイル名',
  'compose.generate': 'PDF を作成',
  'compose.generating': '{total} 枚中 {done} 枚目を処理しています…',
  'compose.done': '{pages} ページの PDF を作成しました（{size}）',
  'compose.download': 'PDF をダウンロード',
  'compose.failed': '作成に失敗しました：{detail}',
  'compose.cancel': 'キャンセル',
  'topdf.queued': '順番待ち',
  'topdf.stage.render': 'レイアウト中',
  'topdf.stage.layout': 'ページ分割中',
  'topdf.stage.images': '画像を処理中',
  'topdf.stage.write': 'PDF を書き出し中',
  'topdf.done': '変換が完了しました',
  'topdf.failed': '変換に失敗しました：{detail}',
  'topdf.cancelled': 'キャンセルしました',
  'topdf.download': 'PDF をダウンロード',
  'topdf.imagesSkipped.one': '画像 1 件を埋め込めませんでした',
  'topdf.imagesSkipped.other': '画像 {count} 件を埋め込めませんでした',
  'topdf.unsupportedImages':
    '{formats} 画像は未対応です。Word で PNG/JPEG に置き換えて再試行してください',
  'topdf.charactersReplaced':
    '珍しい文字や絵文字 {count} 個を □ に置き換えました。原文と照合してください',
  'topdf.blockedContent':
    '外部または安全でない内容 {count} 件をブロックしました。画像は端末から追加してください',
  'error.invalid-page-range':
    'ページ範囲が無効、または対象ページがありません。範囲を修正して再試行してください',
  'warning.scan-image-fallback':
    '{page} ページのスキャン領域を画像で保持しました。画像内の文字は編集できません。文字が必要な場合は「画像を保持」をオフにして再試行してください',
  'warning.scan-layout-review':
    '{page} ページはスキャンのテキスト層を使用しています。図表やレイアウトが復元されない場合があるため、原文と照合してください',
  'warning.scan-layout-review.ocr':
    '{page} ページはスキャンの文字認識によるものです。図表やレイアウトが復元されない場合があるため、原文と照合してください',
  'topdf.pastedName': '貼り付けた Markdown',
  'topdf.assetsAdded.one': '画像 1 件を保持しました。.md の変換時に使います',
  'topdf.assetsAdded.other': '画像 {count} 件を保持しました。.md の変換時に使います',
  'docpdf.page.label': '用紙',
  'docpdf.page.a4': 'A4',
  'docpdf.page.letter': 'Letter',
  'docpdf.margin.label': '余白',
  'docpdf.margin.narrow': '狭い',
  'docpdf.margin.normal': '標準',
  'docpdf.margin.wide': '広い',
  'docpdf.fontSize.label': '本文の文字サイズ',
  'docpdf.cjk.label': '日中韓フォント',
  'docpdf.cjk.auto': '表示言語に合わせる',
  'docpdf.cjk.zh-CN': '簡体字中国語',
  'docpdf.cjk.zh-TW': '繁体字中国語',
  'docpdf.cjk.ja': '日本語',
  'docpdf.cjk.ko': '韓国語',
  'docpdf.cjk.hint':
    'PDF にフォントは埋め込まず、日中韓の文字は閲覧ソフト側のフォントで表示されます。文字種に合わせて選ぶと字形が正しくなります。',
  'docpdf.word.hint': '用紙・余白・ヘッダーとフッターは文書の設定に従います。',
  'advanced.also.markdown': 'Markdown も作成する',
  'advanced.also.docx': 'Word も作成する',
  'seo.how.md.2':
    '詳細設定で画像の抽出や表の検出を選びます。スキャンしたページには OCR が使えます。',
  'seo.how.md.3':
    '.md をダウンロードするか .markdown.zip を展開し、assets フォルダーを移動せずに Markdown エディターで開きます。',
  'seo.how.write.1': 'Markdown を貼り付けるか、.md と参照先のローカル画像を一緒にドラッグします。',
  'seo.how.write.2':
    '詳細設定で用紙、余白、文字サイズを選びます。変換済みのファイルにも再変換で適用できます。',
  'seo.how.write.3': 'PDF を保存し、画像、表、長いコード行の表示を確認します。',
  'seo.how.merge.1':
    '写真、スクリーンショット、スキャン画像を追加します。画像 1 枚が PDF の 1 ページになります。',
  'seo.how.merge.2':
    'サムネイルを並べ替え、必要な画像を回転します。画像に合わせるか、A4 またはレターを選びます。',
  'seo.how.merge.3': '余白と画質を確認し、まとめた PDF を作成して保存します。',
  'seo.how.convert.2':
    'JPG、PNG、WebP から選びます。透過画像を JPG にする場合は背景色を指定できます。',
  'seo.how.resize.2':
    '長辺、幅、高さ、割合から選びます。寸法を固定するときはピクセル数と切り抜き、または余白を指定します。',
  'seo.how.topdf.1': 'Word 文書（.docx）を 1 つ以上選択するか、ドラッグします。',
  'seo.how.topdf.2':
    '文書の用紙設定、余白、ヘッダーとフッターを読み取り、ブラウザで改ページ位置を計算します。',
  'seo.how.topdf.3': 'PDF をダウンロードし、改行、改ページ、複雑な表の位置を確認します。',
  'topdf.error.invalid': '有効な Word 文書（.docx）ではないか、ファイルが壊れています',
  'topdf.editor.toggle': 'Markdown を直接貼り付け・入力',
  'topdf.editor.resume': 'Markdown の編集を続ける',
  'topdf.editor.title': 'Markdown の内容',
  'topdf.editor.collapse': 'エディターを閉じる',
  'topdf.editor.placeholder': '# 見出し\n\nここに Markdown を貼り付けるか入力してください…',
  'topdf.editor.convert': 'PDF に変換',
  'topdf.editor.clear': 'クリア',
  'features.vector.title': '文字を選択できるベクター PDF',
  'features.vector.body':
    '本文を選択、検索、コピーできます。フォントは PDF 閲覧ソフトのものを使います。',
  'features.markdown.title': 'Markdown と画像',
  'features.markdown.body': '見出し、リスト、表を出力し、抽出した画像は assets/ にまとめます。',
  'features.word.title': '文書の設定を反映',
  'features.word.body': '.docx の用紙と余白を使い、表やヘッダー、フッターを引き継ぎます。',
  'features.write.title': 'コード、表、画像',
  'features.write.body':
    'コードブロック、タスクリスト、ローカル画像に対応。用紙と本文の文字サイズを選べます。',
  'features.pages.title': '1 ページに画像 1 枚',
  'features.pages.body': 'ページを元の画像に合わせるか、縦横比を保って A4 やレターに配置できます。',
  'features.formats.title': 'JPG・PNG・WebP',
  'features.formats.body': 'PNG と WebP は透過を維持できます。JPG では背景色を指定できます。',
  'features.sizing.title': '比率またはピクセル指定',
  'features.sizing.body':
    '一括で比率を保って縮小するか、幅と高さを決めて中央の切り抜きや余白を選べます。',
  'features.compose.title': '並べ替えと回転',
  'features.compose.body': 'サムネイルでページ順を決め、写真ごとに回転して余白を調整できます。',
  'seo.faq.md.q1': '.md と ZIP のどちらが出力されますか？',
  'seo.faq.md.a1':
    '画像がなければ .md を保存します。画像がある場合は .markdown.zip に Markdown、画像の入った assets/、元のページと位置を記録した manifest.json が入ります。展開後もフォルダー構成を保ってください。',
  'seo.faq.md.q2': '表はどの形式で書き出されますか？',
  'seo.faq.md.a2':
    '通常の表は GitHub Flavored Markdown 形式です。結合セルがある表は HTML で書き出すため、HTML に対応したエディターで確認してください。',
  'seo.faq.docx.q1': '古い .doc ファイルも使えますか？',
  'seo.faq.docx.a1':
    '対応形式は .docx です。Word などで .doc を開き、.docx として保存してください。拡張子の変更だけでは変換できません。',
  'seo.faq.docx.q2': 'Word と同じ位置で改ページされますか？',
  'seo.faq.docx.a2':
    'ブラウザで文書の設定に沿って再配置します。フォント、テキストボックス、ワードアート、複雑な表の影響で改行や改ページが変わることがあります。印刷前に原稿と比較してください。',
  'seo.faq.text.q1': 'PDF の文字はコピーや検索ができますか？',
  'seo.faq.text.a1':
    '本文は PDF のテキストとして保存され、選択や検索ができます。画像内の文字は画像のままです。フォントを埋め込まないため、表示は閲覧ソフトによって異なることがあります。',
  'seo.faq.write.q1': 'Markdown の画像が表示されない場合は？',
  'seo.faq.write.a1':
    '.md と画像をフォルダーごと追加します。例えば images/a.png を参照する場合は、その構成を保ってください。後から画像を追加して再変換することもできます。外部 URL の画像は取得しません。',
  'seo.faq.write.q2': 'Markdown を直接貼り付けられますか？',
  'seo.faq.write.a2':
    'はい。エディターに貼り付け、見出し、リスト、表、コードブロック、タスクリストを確認します。用紙と文字サイズを選んで PDF を作成してください。',
  'seo.faq.merge.q1': '写真のページ順はどうやって指定しますか？',
  'seo.faq.merge.a1':
    'サムネイルの順番がページ順になります。ファイル名順、逆順、ドラッグでの並べ替えに対応し、各画像を 90° ずつ回転できます。',
  'seo.faq.merge.q2': 'スキャン画像の文字は検索できますか？',
  'seo.faq.merge.a2':
    '画像を 1 ページずつ配置する処理では OCR を行いません。文字を抽出する場合は、保存した PDF を Word または Markdown への変換ツールで読み取ってください。',
  'seo.faq.merge.q3': '画像の周囲に余白を付けずに保存できますか？',
  'seo.faq.merge.a3':
    '画像に合わせたサイズを選び、余白をなしにします。A4 やレターでは縦横比を保って中央に配置するため、比率が異なると余白ができます。',
  'seo.faq.convert.q1': 'JPG、PNG、WebP のどれを選べばよいですか？',
  'seo.faq.convert.a1':
    '写真の共有には JPG、スクリーンショットや細い線を含む図には PNG が適しています。透過を保ちつつ容量を抑えたい場合は、利用先で WebP を開けるか確認してください。',
  'seo.faq.convert.q2': 'SVG を PNG に変換した後も拡大できますか？',
  'seo.faq.convert.a2':
    '変換した PNG、JPG、WebP のピクセル数は固定です。大きな画像が必要になったら、元の SVG から必要な寸法で書き出してください。',
  'seo.faq.resize.q1': '縦横比を保って指定サイズにするには？',
  'seo.faq.resize.a1':
    '幅と高さを指定します。中央で切り抜くと枠からはみ出た部分が取り除かれます。全体を収めると画像は切れず、上下または左右に余白ができます。',
  'seo.faq.resize.q2': '300 DPI にするとピクセル数も増えますか？',
  'seo.faq.resize.a2':
    '増えません。DPI は JPG と PNG に書き込む印刷サイズの情報です。WebP には付きません。ピクセル数を変えるには幅、高さ、割合を調整します。',
  'seo.faq.q6': 'PDF は何ページまで変換できますか？',
  'seo.faq.a6':
    '1 ファイルにつき先頭から {limit} ページまで処理します。長い文書は先に分割し、変換後にレポートでページ数を確認してください。',

  'advanced.toggle': '詳細オプション',
  'advanced.reset': '初期設定に戻す',

  'ocr.label': 'スキャン文書の認識（OCR）',
  'ocr.auto': '自動',
  'ocr.auto.hint': 'テキスト層のないページだけを認識します。通常の PDF には影響しません。',
  'ocr.off': 'オフ',
  'ocr.off.hint': 'スキャンページは認識せず、空白になります。',
  'ocr.force': '全ページ',
  'ocr.force.hint':
    'すべてのページを認識します。かなり遅くなるので、テキスト層が壊れている場合だけ使ってください。',
  'ocr.quality.label': '認識精度',
  'ocr.quality.fast': '標準',
  'ocr.quality.balanced': '高',
  'ocr.quality.fast.hint': '小さいモデル（約 6 MB）。一般的なスキャン文書には十分です。',
  'ocr.quality.balanced.hint': '大きいモデル（約 30 MB）。小さい文字やぼやけたページに強いです。',
  'ocr.language.label': '認識言語',
  'ocr.language.auto': '表示言語に合わせる',
  'ocr.language.zh': '簡体字中国語 + 英語',
  'ocr.language.zh-Hant': '繁体字中国語 + 英語',
  'ocr.language.en': '英語のみ',
  'ocr.language.ja': '日本語 + 英語',
  'ocr.download.hint':
    '初めてスキャン文書を認識するときに認識コンポーネント（約 {size}）をダウンロードします。その後はブラウザに保存され、オフラインでも使えます。ダウンロードのみで、アップロードはしません。',
  'ocr.japaneseNeedsSmall':
    '標準精度は日本語に対応していないため、自動的に高精度に切り替えました。',
  'ocr.cache.status': '保存済みの認識モデル {size}',
  'ocr.cache.clear': '削除',
  'ocr.unavailable':
    'このブラウザはスキャン認識に必要な WebAssembly SIMD に対応していないため、OCR は無効です。通常の PDF は変換できます。',

  'content.label': '内容',
  'content.editable': 'レイアウトを保持',
  'content.editable.hint': '見出し・段落・リスト・表・画像を認識します。',
  'content.plain': 'テキストのみ',
  'content.plain.hint':
    '読み順どおりのプレーンテキストを出力します。複雑なレイアウトでは最も安全です。',

  'layout.label': 'レイアウトの詳細',
  'layout.columns': '段組みを検出',
  'layout.tables': '罫線のある表を検出',
  'layout.images': '画像を保持',
  'layout.headerFooter': 'ヘッダーとフッターを検出',
  'layout.keepHeaderFooter': 'Word のヘッダー / フッターとして書き出す',

  'queue.title': '変換キュー（{count}）',
  'queue.downloadAll': 'まとめて zip でダウンロード（{count}）',
  'queue.clear': 'リストを消去',

  'job.cancel': 'キャンセル',
  'job.retry': '再試行',
  'job.remove': '削除',
  'job.download.docx': 'Word をダウンロード',
  'job.download.markdown': 'Markdown をダウンロード',
  'job.download.markdown-bundle': 'Markdown 一式をダウンロード',
  'job.report.show': '変換レポートを表示',
  'job.report.hide': '変換レポートを閉じる',
  'job.password.label': 'この PDF にはパスワードがかかっています',
  'job.password.placeholder': 'パスワードを入力して再試行',
  'job.password.submit': '解除して変換',

  'stage.queued': '待機中',
  'stage.loading': 'PDF を解析',
  'stage.extracting': '内容を読み取り',
  'stage.ocr-model': 'OCR を準備',
  'stage.ocr': '文字を認識',
  'stage.analyzing': 'レイアウト解析',
  'stage.writing': 'ファイル生成',
  'stage.completed': '完了',
  'stage.failed': '失敗',
  'stage.cancelled': 'キャンセル済み',

  'progress.queued': '順番待ちです',
  'progress.loading': 'PDF を解析しています…',
  'progress.extracting': '{page} / {total} ページを読み取り中',
  'progress.ocr-model-download': '認識モデルを準備中 {loaded} / {total}',
  'progress.ocr-model-init': '認識エンジンを初期化しています',
  'progress.ocr-model-ready': '認識エンジンの準備ができました',
  'progress.ocr': '{page} ページはスキャン画像です。文字を認識しています…',
  'progress.analyzing': 'レイアウトを解析しています…',
  'progress.writing-docx': 'Word ファイルを生成しています…',
  'progress.writing-markdown': 'Markdown を生成しています…',
  'progress.completed': '変換が完了しました',
  'progress.failed': '変換に失敗しました',
  'progress.cancelled': 'キャンセルしました',

  'error.cancelled': '変換をキャンセルしました',
  'error.password-required': 'この PDF を開くにはパスワードが必要です',
  'error.password-incorrect': 'パスワードが違います',
  'error.invalid-pdf': '有効な PDF ではないか、ファイルが壊れています',
  'error.unknown': '変換に失敗しました：{detail}',
  'error.read-file': 'ファイルを読み込めませんでした',

  'report.pages': 'ページ数',
  'report.characters': '文字数',
  'report.tables': '表',
  'report.images': '画像',
  'report.ocrPages': 'OCR ページ',
  'report.ocrEngine': 'OCR エンジン',
  'report.duration': '所要時間',
  'report.warnings': '確認をおすすめする注意 {count} 件',
  'report.more': '… 他 {count} 件は省略',
  'report.pageDetails': 'ページ別の詳細',
  'report.col.page': 'ページ',
  'report.col.confidence': '信頼度',
  'report.col.columns': '段',
  'report.col.paragraphs': '段落',
  'report.col.headings': '見出し',
  'report.col.lists': 'リスト',
  'report.col.tables': '表',
  'report.col.images': '画像',
  'report.col.characters': '文字数',

  'warning.encrypted-pdf': 'ファイルは暗号化されています',
  'warning.page-extract-failed': '{page} ページを解析できずスキップしました：{reason}',
  'warning.page-render-failed': '{page} ページを描画できず、画像と OCR が使えません：{reason}',
  'warning.page-render-downscaled':
    '{page} ページが大きすぎるため、描画倍率を {from}× から {to}× に下げました',
  'warning.image-extract-failed': '{page} ページの画像を取り出せませんでした：{reason}',
  'warning.operator-list-failed':
    '{page} ページのベクター情報を読めず、表や画像が欠ける可能性があります：{reason}',
  'warning.low-confidence-reading-order':
    '{page} ページの段組み判定に自信がありません（{columns} 段）。読み順を確認してください',
  'warning.low-confidence-table':
    '{page} ページの表は罫線が不完全です（完成度 {percent}%）。行と列がずれている可能性があります',
  'warning.table-dropped': '{page} ページの表は信頼度が低いため出力しませんでした',
  'warning.ocr-applied': '{page} ページの文字は OCR によるもので、認識誤りを含む可能性があります',
  'warning.ocr-failed': '{page} ページの OCR に失敗しました：{reason}',
  'warning.ocr-skipped': '{page} ページは OCR が必要でしたが描画できずスキップしました',
  'warning.ocr-sparse-kept-image':
    '{page} ページは {count} 文字しか認識できなかったため、図表とみなして画像のまま残しました',
  'warning.ocr-model-unverified':
    'モデル {model} のチェックサムが内蔵の一覧と一致しません（上流で更新された可能性）。そのまま使用しました',
  'warning.markdown-table-html':
    '結合セルを含む表は Markdown で表現できないため、HTML の表として埋め込みました',
  'warning.rotated-text-flattened':
    '{page} ページに回転したテキストが {count} 箇所あり、通常の段落として出力しました',
  'warning.vertical-text-flattened': '{page} ページの縦書きテキストを横書きで出力しました',
  'warning.font-substituted': 'フォント {from} を {to} に置き換えました',
  'warning.page-limit-exceeded':
    '文書は {total} ページありますが、設定により先頭 {limit} ページのみ変換しました',
  'warning.page-size-clamped':
    '{page} ページは Word のページサイズ上限を超えるため（縦長画像）、A4 に流し込みました',
  'warning.scan-page-resized':
    '{page} ページはサイズが特殊なスキャン（大判スキャンやスマートフォンの画面）のため、文字が通常の大きさになるよう A4 の比率に合わせました',
  'warning.no-text-found': '{page} ページから文字を取り出せませんでした',

  'meta.imageAlt': 'Local PDF のブラウザで使える 9 種類の PDF・画像ツール',
  'meta.description':
    'PDF を編集可能な Word（.docx）に無料で変換。段落、表、画像を復元し、スキャンしたページは OCR で読み取ります。登録もファイルのアップロードも不要です。',
  'meta.suffix': '無料で利用でき、ファイルのアップロードは不要です。',
  'seo.how.title': '使い方は 3 ステップ',
  'seo.how.1': 'PDF をページにドロップするか、Ctrl+V で貼り付けるか、まずサンプルを試します。',
  'seo.how.2':
    'ブラウザで文字を抽出し、段落や表を復元します。スキャンしたページには必要に応じて OCR を使います。',
  'seo.how.3': '.docx をダウンロードし、Word で開いて変換レポートに示されたページを確認します。',
  'seo.why.title': 'なぜローカルで変換するのか',
  'seo.why.body':
    '文書の読み取りからファイルの生成までブラウザ内で行い、内容はアップロードしません。通信内容はブラウザのネットワークパネルで確認できます。',
  'seo.faq.title': 'よくある質問',
  'seo.faq.q1': '本当に無料ですか？',
  'seo.faq.a1':
    'MIT ライセンスのオープンソースです。登録不要で無料、透かしは入りません。扱えるファイルサイズは端末のメモリとブラウザによって異なります。',
  'seo.faq.q2': 'ファイルはアップロードされますか？',
  'seo.faq.a2':
    'アップロードしません。変換は端末内で行います。初回に必要なプログラムやフォントを取得する場合も、ファイルの内容は送信しません。',
  'seo.faq.q3': 'スキャンした PDF も変換できますか？',
  'seo.faq.a3':
    'はい。テキスト層のないページには標準で PaddleOCR を使います。初回に必要なデータを取得し、端末内で文字を読み取ります。不鮮明な原稿や傾いたページは校正してください。',
  'seo.faq.q4': 'Word の再現度はどのくらいですか？',
  'seo.faq.a4':
    '段落、見出し、リスト、罫線付きの表、画像、ヘッダーやフッターを復元します。フォントによって改行や改ページが変わることがあります。複雑な段組みは原稿と見比べてください。',
  'seo.faq.q5': '対応ブラウザは？',
  'seo.faq.a5':
    '最近の Chrome、Edge、Firefox または Safari 16.4 以降を推奨します。スマートフォンでは小さなファイルを、大きなファイルはメモリに余裕のあるパソコンでお試しください。',

  'footer.license': 'MIT ライセンス',

  'compat.unsupported.title': 'このブラウザでは動作しません',
  'compat.unsupported.body':
    '変換には Web Worker、WebAssembly、OffscreenCanvas が必要ですが、このブラウザはいずれかに対応していません。最新の Chrome、Edge、Firefox、または Safari（16.4 以降）をお使いください。',
  'compat.mobile.copy': 'このページのリンクをコピー',
  'compat.mobile.copied': 'コピーしました',
  'compat.mobile.dismiss': 'メモリの注意を閉じる',
  'compat.lowMemory':
    'この端末はメモリが少ないため、大きなファイルは失敗することがあります。1 ファイルずつ変換してください。',

  'features.label': 'Local PDF の特長',
  'features.local.title': 'ファイルは端末から出ません',
  'features.local.body': '読み込みから変換までブラウザで行い、ファイルの内容は送信しません。',
  'features.editable.title': '本当に編集できる Word',
  'features.editable.body':
    '段落・見出し・リスト・表・画像・ヘッダーとフッターを再構築します。ページ画像を貼るだけではありません。',
  'features.ocr.title': 'スキャンは自動で文字認識',
  'features.ocr.body':
    'テキスト層のないページは自動で OCR。中国語・英語・日本語など 50 以上の言語に対応。',
  'features.free.title': '無料・オープンソース',
  'features.free.body': 'MIT ライセンス。登録不要、回数制限なし、透かしなし。',

  'job.elapsed': '経過 {time}',
  'job.duration': '所要時間 {time}',
  'job.eta.underMinute': '残り 1 分未満',
  'job.eta.minutes': '残り約 {count} 分',
  'job.eta.hours': '残り約 {hours} 時間 {minutes} 分',
  'job.large.size':
    '大きなファイル（{size}）のため時間がかかります。このページを開いたままにしてください。他のタブに切り替えても、タイトルバーに進捗が表示されます。',
  'job.large.pages':
    'このファイルは {pages} ページ（{size}）あり、時間がかかります。このページを開いたままにしてください。他のタブに切り替えても、タイトルバーに進捗が表示されます。',
  'job.large.ocr':
    'スキャン文書のため 1 ページずつ文字認識を行います。通常の PDF よりかなり時間がかかり、速度はパソコンの性能に依存します。',
  'job.pageLimit': '文書は {total} ページありますが、今回は先頭 {limit} ページのみ変換します。',
  'job.retryPlain': '「テキストのみ」で再試行',

  'error.out-of-memory': 'ブラウザのメモリが不足し、変換が中断しました',
  'error.worker-crashed': '変換プロセスが予期せず終了しました。メモリ不足の可能性が高いです',
  'error.memory.hint':
    '対処法：他のタブを閉じて再試行する。「テキストのみ」モードにして画像を保持しない。PDF を分割して別々に変換する。',
  'warning.image-budget-exceeded':
    '画像の合計が上限 {limit} に達したため、{page} ページ以降の画像は保持しません',
  'summary.imageBudget': '画像が上限 {limit} を超えたため {page} ページ以降は保持していません',
  'warning.scan-text-layer':
    '{count} ページはテキスト層付きのスキャンです。テキスト層を出力し、ページ全体のスキャン画像は保持していません',

  'app.skip': '本文へ移動',
  'app.titleDone': '✅ 変換完了',
  'drop.switched': '「{tool}」に切り替えました',
  'drop.sample.markdown': 'ファイルがない場合はサンプルの Markdown を入力',
  'queue.zipping': 'まとめています…',
  'queue.zipFailed': 'まとめられませんでした。1 つずつダウンロードしてください',
  'job.copy': 'Markdown をコピー',
  'job.copied': 'クリップボードにコピーしました',
  'job.copyFailed': 'コピーできませんでした。ファイルをダウンロードしてください',
  'topdf.editor.sample': 'サンプルを入力',
  'topdf.editor.sampleText':
    '# サンプル文書\n\nこれは **Markdown** の一例です。PDF にしても文字は選択・検索できます。\n\n## リスト\n\n- 箇条書き\n- 二つ目\n  1. 入れ子の番号付きリスト\n  2. 二番目の手順\n\n## タスク\n\n- [x] 完了\n- [ ] 未完了\n\n## 表\n\n| 品目 | 数量 | 備考 |\n| --- | ---: | --- |\n| りんご | 3 | 赤い |\n| みかん | 12 | 甘酸っぱい |\n\n## コード\n\n```js\nconsole.log("Hello, Local PDF");\n```\n\n> 引用：ファイルは端末から出ません。\n\n[詳しく見る](https://localpdfconverter.com)\n',
  'images.range.label': 'ページ範囲',
  'images.range.placeholder': '全ページ',
  'images.range.hint':
    '空欄なら全ページ。例：1-3, 5, 8- は 1〜3 ページ、5 ページ、8 ページ以降を指します。',
  'images.range.invalid': 'ページ範囲が無効です。1-3, 5, 8- のように修正してから変換してください。',
  'summary.pageRange': '{range} ページ',
  'nav.imageTools': '画像ツール',
  'nav.compress': '圧縮',
  'nav.convert': '形式変換',
  'nav.resize': 'サイズ変更',
  'tool.compress-images.title': '画像を圧縮',
  'tool.compress-images.lede':
    'JPG、PNG、WebP 画像を一括圧縮。画質やファイルサイズの目標値を指定でき、PNG と WebP の透過を維持します。',
  'tool.convert-images.title': '画像の形式を変換',
  'tool.convert-images.lede':
    'PNG、WebP、静止 GIF、BMP、AVIF、SVG などを JPG、PNG、WebP に一括変換。JPG の背景色も選べます。',
  'tool.resize-images.title': '画像サイズを変更',
  'tool.resize-images.lede':
    '幅、高さ、長辺、割合で画像を一括縮小。ピクセル数を指定し、中央で切り抜くか余白を付けて収めることもできます。',
  'drop.title.imageTools': '画像またはフォルダーをここにドロップ、またはクリックして選択',
  'drop.hint.imageTools':
    'JPG・PNG・WebP・GIF・BMP・AVIF・SVG に対応\u00a0· 何枚でもまとめて選べます\u00a0· 画像はこのパソコンから出ません',
  'drop.folder': 'フォルダーを選択',
  'drop.folder.long': 'フォルダーごと選ぶこともできます',
  'compat.mobile.banner':
    '大きなファイルやスキャン文書は、メモリに余裕のあるパソコンでの変換をおすすめします。',
  'compose.itemFailed':
    '{index} 枚目の画像（{name}）を読み込めませんでした。削除するか PNG / JPG に変換してから再試行してください。',
  'img.settings': '処理の設定',
  'img.count.one': '1 枚の画像を選択中',
  'img.count.other': '{count} 枚の画像を選択中',
  'img.listHint':
    'サムネイルをクリックすると元の画像と比較できます。設定を変えると自動で処理し直します。',
  'img.output.label': '出力形式',
  'img.output.keep': '元の形式',
  'img.output.jpeg': 'JPG',
  'img.output.png': 'PNG',
  'img.output.webp': 'WebP',
  'img.output.keep.hint':
    '各画像の形式を保ちます。GIF・BMP・AVIF など書き戻せない形式は PNG か JPG で保存します。',
  'img.output.jpeg.hint':
    'JPG は小さくどこでも開けるので写真向き。透過は使えず、透明部分は背景色で塗りつぶします。',
  'img.output.png.hint':
    'PNG はスクリーンショットやアイコン、透過が必要な画像向き。可逆圧縮か減色圧縮です。',
  'img.output.webp.hint':
    'WebP は JPG・PNG より小さく、透過にも対応。一部の古いソフトでは開けません。',
  'img.quality.label': '画質',
  'img.quality.high': '高画質',
  'img.quality.standard': '標準',
  'img.quality.small': '最小',
  'img.quality.high.hint': '高画質：JPG / WebP 品質 90、PNG は可逆。',
  'img.quality.standard.hint':
    '標準：JPG / WebP 品質 80 で見た目はほぼ変わりません。PNG は 256 色に減色。',
  'img.quality.small.hint':
    '最小：JPG / WebP 品質 65。PNG は 64 色に減色し、グラデーションが粗く見えることがあります。',
  'img.quality.target':
    'サイズ上限に収まる画質を自動で選び、足りなければ縦横比を保って縮小します（1 MB = 1024 KB）。',
  'img.target.value': '1 枚あたりのサイズ上限（KB）',
  'img.resize.label': '寸法',
  'img.resize.long': '長辺を指定',
  'img.resize.width': '幅を指定',
  'img.resize.height': '高さを指定',
  'img.resize.percent': 'パーセント',
  'img.resize.exact': '正確なサイズ',
  'img.resize.long.hint':
    '横長・縦長どちらも長い辺に合わせて縦横比を保って縮小します。小さい画像は拡大しません。',
  'img.resize.width.hint': '幅を指定値に縮め、高さは比率に従います。幅が狭い画像は拡大しません。',
  'img.resize.height.hint':
    '高さを指定値に縮め、幅は比率に従います。高さが低い画像は拡大しません。',
  'img.resize.percent.hint': '幅と高さを同じ割合で縮小します。',
  'img.resize.exactWidth': '幅（ピクセル）',
  'img.resize.exactHeight': '高さ（ピクセル）',
  'img.fit.cover': '切り抜いて埋める',
  'img.fit.contain': '全体を収める',
  'img.fit.cover.hint':
    '縦横比を保ってこのサイズを覆うように拡大縮小し、はみ出た部分を中央基準で切り取ります。',
  'img.fit.contain.hint':
    '縦横比を保ってこのサイズに収めます。余白は透明のままになります（JPG は白で塗りつぶします）。',
  'img.dpi.label': 'DPI',
  'img.dpi.none': '設定しない',
  'img.dpi.hint':
    'DPI は印刷サイズの目印でピクセルは変わりません。JPG と PNG で有効、WebP は非対応です。',
  'img.startMore.one': '残りの 1 枚を処理',
  'img.startMore.other': '残りの {count} 枚を処理',
  'img.processing': '処理中… {total} 枚中 {done} 枚完了',
  'img.status.ready': '未処理',
  'img.status.queued': '待機中',
  'img.status.processing': '処理中',
  'img.status.kept': '元のまま',
  'img.status.skipped': 'スキップ',
  'img.status.failed': '失敗',
  'img.note.format': '{format} で保存',
  'img.note.alpha': '透明部分を塗りつぶしました',
  'img.note.limited': '大きすぎるため {width} × {height} に縮小しました',
  'img.note.shrunk': 'サイズ上限に収めるため {width} × {height} に縮小しました',
  'img.note.missed': '{size} 以下にはできませんでした。可能な限り小さくした結果です',
  'img.note.dpi': 'WebP には DPI を記録できません',
  'img.note.palette': '{colors} 色に減色しました',
  'img.note.larger': '元の画像より大きい',
  'img.error.animated':
    'アニメーション画像には未対応のためスキップしました（最初のフレームしか残らないため）',
  'img.error.heic':
    'このブラウザは HEIC を読み込めません。Safari でこのページを開くか、iPhone の 設定 › カメラ › フォーマット で「互換性優先」を選んでください',
  'img.error.decode':
    'このブラウザではこの {format} 画像を読み込めません。ファイルが壊れている可能性があります',
  'img.error.memory':
    'メモリ不足でこの画像を処理できませんでした。ほかのタブを閉じて再試行してください',
  'img.error.encode': '画像を作成できませんでした',
  'img.error.unknown': '処理に失敗しました：{detail}',
  'img.compare': '比較',
  'img.compare.open': '{name} の元の画像と結果を比較',
  'img.compare.original': '元の画像',
  'img.compare.result': '結果',
  'img.compare.actual': '実寸',
  'img.compare.close': '閉じる',
  'img.compare.slider': '左右にドラッグして元の画像と結果を比較',
  'img.compare.hint':
    '仕切り線をドラッグ（または左右キー）して比較。「実寸」にチェックすると細部を確認できます。',
  'img.download': 'ダウンロード',
  'img.download.named': '{name} をダウンロード',
  'img.downloadAll': 'まとめてダウンロード（{count} 枚）',
  'img.remove': '{name} を削除',
  'img.summary.done': '{count} 枚：{before} → {after}',
  'img.saved': '{percent}% 削減',
  'img.grew': '{percent}% 増加',
  'features.shrink.title': '画質や目標サイズで圧縮',
  'features.shrink.body':
    'JPG と WebP は画質を調整し、PNG は透過を保って減色します。容量の目標も設定できます。',
  'features.batch.title': 'まとめて処理、まとめて保存',
  'features.batch.body':
    '数百枚やフォルダーごとドロップして自動でまとめて処理し、元のフォルダー構成のまま 1 つの zip にします。',
  'seo.how.image.1':
    '画像やフォルダーごとページにドロップするか、Ctrl+V でスクリーンショットを貼り付けます。',
  'seo.how.image.2': '画質または 1 枚あたりの目標サイズを選び、圧縮後の寸法と容量を確認します。',
  'seo.how.image.3':
    'サムネイルをクリックして元の画像と比較し、1 枚ずつ、またはまとめて zip でダウンロードします。',
  'seo.why.image':
    '写真やスクリーンショットはブラウザ内で読み込み、処理して保存します。アップロードは不要で、通信はネットワークパネルで確認できます。',
  'seo.faq.image.q1': '画像はアップロードされますか？',
  'seo.faq.image.a1': '画像はブラウザ内で処理します。選んだ写真や画像はサーバーに送信されません。',
  'seo.faq.image.q2': 'PNG の透過は保たれますか？',
  'seo.faq.image.a2':
    'はい。PNG と WebP で出力すれば透過は残ります。JPG は透過を持てないため、透明部分は既定で白になります（「画像の形式を変換」では色を選べます）。',
  'seo.faq.image.q3': '「元のまま」と表示される画像があるのはなぜですか？',
  'seo.faq.image.a3':
    '再圧縮しても小さくならない場合（最適化済みの画像によくあります）は元のファイルをそのまま返すので、大きくなることはありません。さらに小さくしたいときは寸法や画質を下げるか、WebP / JPG で保存してください。',
  'seo.faq.image.q4': '200 KB 以下など、指定したサイズに圧縮できますか？',
  'seo.faq.image.a4':
    '画質の設定でサイズ指定を選び、200 KB と入力します。圧縮を調整し、必要に応じて縦横比を保って縮小します。小さすぎる目標は超える場合があるため、結果を確認してください。',
  'seo.faq.image.q5': '写真の向きや位置情報はどうなりますか？',
  'seo.faq.image.a5':
    '写真はまず撮影時の向きに合わせて回転されます。再エンコードした画像には EXIF が含まれないため、撮影場所やカメラの機種などの情報は削除されます。「元のまま」の画像だけはそのままです。',
  'seo.faq.image.q6': 'HEIC やアニメーション画像には対応していますか？',
  'seo.faq.image.a6':
    'HEIC はブラウザの対応状況によります。iPhone で選択した写真は JPG に変換されることがあります。複数フレームの GIF、APNG、アニメーション WebP を検出すると、先頭フレームだけになるのを防ぐためスキップします。',
  'img.note.unchanged': '設定どおりのため元のまま',
  'img.note.withinTarget': 'もともと {size} 以下のため元のまま',
  'img.note.notSmaller': '再圧縮しても小さくならないため元のまま',
  'img.note.svg': 'SVG を {width} × {height} でラスタライズしました',
  'img.note.svgResize': '大きくしたい場合は「画像サイズを変更」で拡大できます',
  'img.status.done': '完了',
  'img.quality.custom': 'サイズ指定',
  'img.convert.label': '変換先',
  'img.fill.label': '透明部分の色',
  'img.stop': '停止',
  'compose.settings': 'PDF ページの設定',
  'compose.pageSize.fit.hint':
    '各ページを画像と同じ大きさにし、余白を付けません。スクリーンショットや縦長の画像向きです。',
  'compose.pageSize.a4.hint':
    'すべて A4 ページにし、画像は縦横比を保って中央に配置します。横長の画像はページを横向きにします。',
  'compose.pageSize.letter.hint':
    'すべて Letter ページにし、画像は縦横比を保って中央に配置します。横長の画像はページを横向きにします。',
  'job.reconvert': '現在の設定で再変換',
  'job.remove.named': '{name} を削除',
  'job.retry.named': '{name} を再試行',
  'compose.moveLeft.named': '{index} 枚目（{name}）を前へ移動',
  'compose.moveRight.named': '{index} 枚目（{name}）を後ろへ移動',
  'compose.rotate.named': '{index} 枚目（{name}）を 90° 回転',
  'compose.remove.named': '{index} 枚目（{name}）を削除',
  'topdf.assetsCount.one': '参照画像を 1 件読み込み済み（.md 変換時に埋め込みます）',
  'topdf.assetsCount.other': '参照画像を {count} 件読み込み済み（.md 変換時に埋め込みます）',
  'topdf.assetsClear': '画像をクリア',
  'img.fit.label': 'フィット方法',
  'img.summary.doneSimple': '{count} 枚完了（合計 {size}）',
  'img.summary.svg.one': 'ほか SVG 1 枚（{size}）',
  'img.summary.svg.other': 'ほか SVG {count} 枚（{size}）',
  'img.summary.failed.one': '1 枚失敗',
  'img.summary.failed.other': '{count} 枚失敗',
  'img.summary.skipped.one': '1 枚スキップ',
  'img.summary.skipped.other': '{count} 枚スキップ',
  'compat.mobile.copyFailed':
    '自動でコピーできませんでした。上のリンクを選択してコピーしてください',
  'features.pdfImages.title': 'PNG / JPEG・解像度を選べる',
  'features.pdfImages.body':
    '96・150・300 DPI から用途に合わせて選択可能。画面閲覧から印刷品質までページごとに鮮明に書き出します。',
  'features.pdfRange.title': 'ページ範囲指定と zip 一括保存',
  'features.pdfRange.body':
    '全ページでも 1-3, 5, 8- のような範囲指定でも書き出し可能。1 ページは画像そのまま、複数ページは zip にまとめます。',
  'seo.how.pdfImages.1':
    'PDF をページにドロップするか、Ctrl+V で貼り付けるか、まずサンプルを試します。',
  'seo.how.pdfImages.2':
    'PNG または JPEG、解像度（96 / 150 / 300 DPI）、必要に応じてページ範囲を選びます。描画はすべてブラウザ内で行われます。',
  'seo.how.pdfImages.3':
    '1 ページなら画像ファイルをそのまま、複数ページならまとめて zip でダウンロードします。',
  'seo.why.pdfImages':
    '請求書、契約書、プレゼン資料の各ページをブラウザ内で PNG または JPG に描画します。PDF はアップロードされません。',
  'seo.faq.pdfImages.q1': '本当に無料ですか？',
  'seo.faq.pdfImages.a1':
    '無料、登録不要で透かしも入りません。各 PDF の先頭から {limit} ページ以内で選択できます。大きなファイルは分けて書き出してください。',
  'seo.faq.pdfImages.q2': 'PDF はアップロードされますか？',
  'seo.faq.pdfImages.a2':
    'PDF は送信されません。描画用のフォントや部品を取得する場合がありますが、各ページは端末内で処理します。',
  'seo.faq.pdfImages.q3': 'PNG と JPEG はどう選べばいいですか？',
  'seo.faq.pdfImages.a3':
    'PNG は可逆圧縮で文字・表・細い線がくっきり残り、圧縮ノイズが出ない代わりにファイルが大きくなります。JPEG は軽く、スキャンや写真・スライド向きで、文字の輪郭はわずかに柔らかくなります。',
  'seo.faq.pdfImages.q4': '96・150・300 DPI のどれを選べばいいですか？',
  'seo.faq.pdfImages.a4':
    '96 DPI は最小サイズで画面確認向け、150 DPI は鮮明さと軽さのバランスがよく普段使いに最適です。300 DPI は印刷品質（A4 で約 2480 × 3508 ピクセル）ですが、サイズが大きく描画にも時間がかかります。',
  'seo.faq.pdfImages.q5': '特定のページだけ書き出せますか？複数ページはどう保存されますか？',
  'seo.faq.pdfImages.a5':
    'できます。「詳細オプション」のページ範囲に 1-3, 5, 8- のように指定すれば対象ページだけ書き出し、空欄なら全ページになります。1 ページなら画像そのまま、複数ページなら 1 つの zip にまとめてダウンロードできます。',
  'seo.faq.pdfImages.q6': 'スキャン PDF やパスワード付き PDF にも対応していますか？',
  'seo.faq.pdfImages.a6':
    '対応しています。スキャンページは OCR を介さずそのまま画像として書き出せ、パスワード付き PDF もブラウザ内で解除して変換できます。パソコンの最新 Chrome・Edge・Firefox・Safari 16.4 以降をおすすめします。',
};
