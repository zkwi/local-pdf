import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useConversionQueue } from './hooks/useConversionQueue.ts';
import { useToPdfQueue } from './hooks/useToPdfQueue.ts';
import { formatToolDocTitle, joinDescription, useI18n } from './i18n/index.tsx';
import type { Locale, MessageKey } from './i18n/index.tsx';
import { SITE } from './site.ts';
import { probeCapabilities } from './ui/capabilities.ts';
import { CompatGate, readMobileAck } from './ui/CompatGate.tsx';
import { Features } from './ui/Features.tsx';
import { droppedFiles } from './ui/files.ts';
import { LanguageSelect } from './ui/LanguageSelect.tsx';
import { Logo } from './ui/Logo.tsx';
import { toolPath, useTool } from './ui/router.ts';
import { SeoContent } from './ui/SeoContent.tsx';
import { ShellContext } from './ui/shell.tsx';
import type { FileSink, Shell } from './ui/shell.tsx';
import { ToolNav } from './ui/ToolNav.tsx';
import { acceptsFile, isImageTool, routeTool, TOOLS } from './ui/tools.ts';
import type { ImageToolId, Tool, ToolActivity, ToolId } from './ui/tools.ts';
import { DocToPdfTool } from './ui/tools/DocToPdfTool.tsx';
import { ImageTool } from './ui/tools/ImageTool.tsx';
import { ImagesToPdfTool } from './ui/tools/ImagesToPdfTool.tsx';
import { PdfConvertTool } from './ui/tools/PdfConvertTool.tsx';

const TOAST_MS = 4000;

const OG_LOCALE: Record<Locale, string> = {
  en: 'en_US',
  'zh-CN': 'zh_CN',
  'zh-TW': 'zh_TW',
  ja: 'ja_JP',
};

/** 首屏各区块按这个序号错开入场（见 styles.css 的 .reveal） */
const reveal = (index: number): CSSProperties => ({ '--i': index }) as CSSProperties;

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target.isContentEditable
  );
}

/** 有模态对话框（如图片对比弹窗）打开时，跳过全局拖放与粘贴，避免后台误入队 */
function hasOpenDialog(): boolean {
  return document.querySelector('dialog[open]') !== null;
}

interface Pending {
  readonly files: readonly File[];
  readonly text?: string;
}

interface ToastState {
  readonly id: number;
  readonly text: string;
}

const IDLE: ToolActivity = { count: 0, busy: false, settled: 0, total: 0 };

/**
 * 页面外壳：顶栏、工具导航、当前工具的标题和面板、卖点和说明。
 * 按 visited 集合懒挂载工具：首屏只挂载当前工具，访问过的工具保持挂载以保留队列和已选图片。
 */
export function App() {
  const { t, locale } = useI18n();
  const caps = useMemo(() => probeCapabilities(), []);
  const [tool, navigate] = useTool();
  const [visited, setVisited] = useState<ReadonlySet<ToolId>>(() => new Set([tool.id]));
  useEffect(() => {
    setVisited((prev) => (prev.has(tool.id) ? prev : new Set([...prev, tool.id])));
  }, [tool.id]);

  const [dragging, setDragging] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastSeq = useRef(0);
  const showToast = useCallback((text: string) => {
    setToast({ id: ++toastSeq.current, text });
  }, []);

  const [imageActivity, setImageActivity] = useState<ToolActivity>(IDLE);
  const [imageToolActivity, setImageToolActivity] = useState<Record<ImageToolId, ToolActivity>>({
    'compress-images': IDLE,
    'convert-images': IDLE,
    'resize-images': IDLE,
  });
  const onImageToolActivity = useCallback((id: ImageToolId, activity: ToolActivity) => {
    setImageToolActivity((prev) => {
      const cur = prev[id];
      return cur.count === activity.count &&
        cur.busy === activity.busy &&
        cur.settled === activity.settled &&
        cur.total === activity.total
        ? prev
        : { ...prev, [id]: activity };
    });
  }, []);
  const imageToolsBusy = Object.values(imageToolActivity).some((activity) => activity.busy);
  /** 后台标签页里转完了：标题挂个 ✅，切回来就摘掉 */
  const [attention, setAttention] = useState(false);
  const sinkRef = useRef<FileSink | null>(null);
  /** 切换工具后要交给新工具的文件：新工具注册接收器时送过去 */
  const pendingRef = useRef<Pending | null>(null);
  const pdfQueue = useConversionQueue();
  const docQueue = useToPdfQueue();
  const ocrAvailable = caps.wasmSimd;

  const shell = useMemo<Shell>(
    () => ({
      setSink: (sink) => {
        sinkRef.current = sink;
        const pending = pendingRef.current;
        if (sink !== null && pending !== null) {
          pendingRef.current = null;
          sink(pending.files, pending.text);
        }
      },
      toast: showToast,
    }),
    [showToast],
  );

  const toolTitle = t(`tool.${tool.id}.title` as MessageKey);
  /** 标签页标题和 og:title 共用的基础标题 */
  const baseTitle =
    tool.id === 'pdf-to-word'
      ? t('app.docTitle')
      : formatToolDocTitle(locale, t('tool.docTitle'), toolTitle);
  /** 当前工具页的完整描述：head meta 与 SeoContent JSON-LD 共用 */
  const description =
    tool.id === 'pdf-to-word'
      ? t('meta.description')
      : joinDescription(locale, t(`tool.${tool.id}.lede` as MessageKey), t('meta.suffix'));

  /**
   * 文件先问当前工具收不收；一个都收不下的话，找能收的工具切过去再交给它。
   * 在 PDF 转 Word 页丢进一份 .docx，就直接跳到 Word 转 PDF 开始转，而不是只说"已忽略"。
   */
  const deliver = useCallback(
    (files: readonly File[], text?: string): boolean => {
      if (files.length > 0 && !files.some((file) => acceptsFile(tool, file))) {
        const target = routeTool(files);
        if (target !== null && target.id !== tool.id) {
          pendingRef.current = { files, text };
          navigate(target);
          showToast(t('drop.switched', { tool: t(`tool.${target.id}.title` as MessageKey) }));
          return true;
        }
      }
      return sinkRef.current?.(files, text) ?? false;
    },
    [navigate, showToast, t, tool],
  );
  const deliverRef = useRef(deliver);
  deliverRef.current = deliver;
  const readErrorRef = useRef(t('error.read-file'));
  readErrorRef.current = t('error.read-file');

  const pdfJobs = pdfQueue.jobs;
  const pdfSettled = pdfJobs.filter((j) => j.status !== 'running' && j.status !== 'queued').length;
  const pdfBusy = pdfSettled < pdfJobs.length;
  const docJobs = docQueue.jobs;
  const docSettled = docJobs.filter((j) => j.status !== 'running' && j.status !== 'queued').length;
  const docBusy = docSettled < docJobs.length;
  const busy = pdfBusy || docBusy || imageActivity.busy || imageToolsBusy;

  // 记录各队列进入本轮忙碌时的已完成基数：标题栏只统计当前未完成批次，不被旧任务干扰
  const pdfBatchBase = useRef(0);
  if (!pdfBusy) pdfBatchBase.current = pdfSettled;
  else pdfBatchBase.current = Math.min(pdfBatchBase.current, pdfSettled);

  const docBatchBase = useRef(0);
  if (!docBusy) docBatchBase.current = docSettled;
  else docBatchBase.current = Math.min(docBatchBase.current, docSettled);

  const imgBatchBase = useRef<Record<ImageToolId, number>>({
    'compress-images': 0,
    'convert-images': 0,
    'resize-images': 0,
  });
  for (const id of ['compress-images', 'convert-images', 'resize-images'] as const) {
    const act = imageToolActivity[id];
    const settled = act.settled ?? 0;
    if (!act.busy) imgBatchBase.current[id] = settled;
    else imgBatchBase.current[id] = Math.min(imgBatchBase.current[id], settled);
  }

  let titleSettled = 0;
  let titleTotal = 0;
  if (pdfBusy) {
    titleSettled += pdfSettled - pdfBatchBase.current;
    titleTotal += pdfJobs.length - pdfBatchBase.current;
  }
  if (docBusy) {
    titleSettled += docSettled - docBatchBase.current;
    titleTotal += docJobs.length - docBatchBase.current;
  }
  if (imageActivity.busy) {
    titleSettled += imageActivity.settled ?? 0;
    titleTotal += imageActivity.total ?? 0;
  }
  for (const id of ['compress-images', 'convert-images', 'resize-images'] as const) {
    const act = imageToolActivity[id];
    if (act.busy) {
      const base = imgBatchBase.current[id];
      titleSettled += Math.max(0, (act.settled ?? 0) - base);
      titleTotal += Math.max(0, (act.total ?? 0) - base);
    }
  }

  // ToolNav 只看 count 和 busy，过滤掉图片逐张进度波动，避免每张图完成都重绘导航
  const prevNavActivity = useRef<Record<ToolId, ToolActivity> | null>(null);
  const toolActivity = useMemo<Record<ToolId, ToolActivity>>(() => {
    const summarize = (jobs: readonly { readonly status: string }[]): ToolActivity => ({
      count: jobs.length,
      busy: jobs.some((job) => job.status === 'running' || job.status === 'queued'),
    });
    const next: Record<ToolId, ToolActivity> = {
      'pdf-to-word': summarize(
        pdfJobs.filter((job) => job.options.output === 'docx' || job.options.output === 'both'),
      ),
      'pdf-to-markdown': summarize(
        pdfJobs.filter((job) => job.options.output === 'markdown' || job.options.output === 'both'),
      ),
      'pdf-to-images': summarize(pdfJobs.filter((job) => job.options.output === 'images')),
      'word-to-pdf': summarize(docJobs.filter((job) => job.source === 'word')),
      'markdown-to-pdf': summarize(docJobs.filter((job) => job.source === 'markdown')),
      'images-to-pdf': { count: imageActivity.count, busy: imageActivity.busy },
      'compress-images': {
        count: imageToolActivity['compress-images'].count,
        busy: imageToolActivity['compress-images'].busy,
      },
      'convert-images': {
        count: imageToolActivity['convert-images'].count,
        busy: imageToolActivity['convert-images'].busy,
      },
      'resize-images': {
        count: imageToolActivity['resize-images'].count,
        busy: imageToolActivity['resize-images'].busy,
      },
    };
    const prev = prevNavActivity.current;
    if (
      prev !== null &&
      TOOLS.every(
        (each) =>
          prev[each.id].count === next[each.id].count && prev[each.id].busy === next[each.id].busy,
      )
    ) {
      return prev;
    }
    prevNavActivity.current = next;
    return next;
  }, [docJobs, imageActivity, imageToolActivity, pdfJobs]);

  // 页面空闲时先把转换 Worker（含 pdf.js，约 2 MB，压缩后约 640 KB）拉起来，第一次转换不用等下载；
  // 浏览器开了省流量的不预先下载，等真要转换时再拉
  const { warmUp } = pdfQueue;
  useEffect(() => {
    if (tool.group !== 'from-pdf') return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) {
      return;
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    if (typeof w.requestIdleCallback === 'function') {
      w.requestIdleCallback(() => warmUp());
      return;
    }
    const timer = setTimeout(() => warmUp(), 1500);
    return () => clearTimeout(timer);
  }, [tool.group, warmUp]);

  // 整页都是投放区：拖着文件进来时盖一层全屏提示，松手交给当前工具；Ctrl+V 粘贴同样接住
  useEffect(() => {
    let depth = 0;
    const resetDrag = (): void => {
      depth = 0;
      setDragging(false);
    };
    const hasFiles = (e: DragEvent): boolean =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const onEnter = (e: DragEvent): void => {
      if (hasOpenDialog() || !hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const onLeave = (e: DragEvent): void => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onOver = (e: DragEvent): void => {
      if (hasOpenDialog() || !hasFiles(e)) return;
      e.preventDefault();
    };
    const onDrop = (e: DragEvent): void => {
      if (hasOpenDialog() || !hasFiles(e)) return;
      e.preventDefault();
      resetDrag();
      // 拖进来的是文件夹就展开成里面的文件（要在事件里同步取条目，再异步读）
      const dropped = droppedFiles(e.dataTransfer);
      if (Array.isArray(dropped)) deliverRef.current(dropped);
      else {
        void dropped.then(
          (files) => deliverRef.current(files),
          () => showToast(readErrorRef.current),
        );
      }
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && depth > 0) resetDrag();
    };
    const onPaste = (e: ClipboardEvent): void => {
      if (hasOpenDialog() || isEditable(e.target)) return;
      const files = [...(e.clipboardData?.files ?? [])];
      const text = files.length === 0 ? e.clipboardData?.getData('text/plain') : undefined;
      if (files.length === 0 && (text === undefined || text === '')) return;
      if (deliverRef.current(files, text)) e.preventDefault();
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragend', resetDrag);
    window.addEventListener('blur', resetDrag);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('dragend', resetDrag);
      window.removeEventListener('blur', resetDrag);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [showToast]);

  // 提示条几秒后自己消失；同文案再次触发也会因 id 递增重新计时
  useEffect(() => {
    if (toast === null) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // 用户切去别的标签页时转完的，标题挂上 ✅，回到本页（或又开始新任务）就摘掉
  const wasBusy = useRef(false);
  useEffect(() => {
    if (busy) setAttention(false);
    else if (wasBusy.current && document.visibilityState === 'hidden') setAttention(true);
    wasBusy.current = busy;
  }, [busy]);
  useEffect(() => {
    if (!attention) return;
    const seen = (): void => {
      if (document.visibilityState === 'visible') setAttention(false);
    };
    document.addEventListener('visibilitychange', seen);
    window.addEventListener('focus', seen);
    return () => {
      document.removeEventListener('visibilitychange', seen);
      window.removeEventListener('focus', seen);
    };
  }, [attention]);

  // 标签页标题跟着工具走；转换中只统计当前未完成批次（含图片工具），关页面前拦一下
  useEffect(() => {
    const base = baseTitle;
    if (busy && titleTotal > 0) document.title = `⏳ ${titleSettled}/${titleTotal} · ${base}`;
    else if (busy) document.title = `⏳ ${base}`;
    else if (attention) document.title = `${t('app.titleDone')} · ${base}`;
    else document.title = base;
  }, [attention, baseTitle, busy, t, titleSettled, titleTotal]);

  // 统一同步当前工具和语言的 canonical、hreflang、description、og:locale 和 Open Graph
  useEffect(() => {
    const page = new URL(toolPath(tool), location.origin);
    const canonical = new URL(page);
    if (new URLSearchParams(location.search).get('lang') === locale) {
      canonical.searchParams.set('lang', locale);
    }
    const head = document.head;
    const set = (selector: string, attribute: string, value: string): void => {
      head.querySelector(selector)?.setAttribute(attribute, value);
    };
    set('link[rel="canonical"]', 'href', canonical.href);
    set('meta[name="description"]', 'content', description);
    set('meta[property="og:title"]', 'content', baseTitle);
    set('meta[property="og:description"]', 'content', description);
    set('meta[property="og:url"]', 'content', canonical.href);
    set('meta[property="og:locale"]', 'content', OG_LOCALE[locale]);
    // hreflang：路径换成当前工具，各语言保留自己的 ?lang=
    for (const link of head.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]')) {
      const lang = new URL(link.href).searchParams.get('lang');
      const url = new URL(page);
      if (lang !== null) url.searchParams.set('lang', lang);
      link.href = url.href;
    }
  }, [baseTitle, description, locale, tool]);

  useEffect(() => {
    if (!busy) return;
    const guard = (e: BeforeUnloadEvent): void => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [busy]);

  return (
    <CompatGate caps={caps} bypassMobile={tool.group === 'image'}>
      <ShellContext.Provider value={shell}>
        <div className="app" data-dragging={dragging || undefined}>
          <a className="skip-link" href="#main">
            {t('app.skip')}
          </a>
          <header className="masthead reveal" style={reveal(0)}>
            <div className="masthead__brand">
              <Logo size={36} />
              <span className="masthead__name">{t('app.title')}</span>
            </div>
            <div className="masthead__actions">
              <LanguageSelect />
              <a
                className="ghlink"
                href={SITE.repo}
                target="_blank"
                rel="noopener noreferrer"
                title={t('app.github')}
              >
                <GitHubIcon />
                <span>GitHub</span>
              </a>
              <span className="badge" title={t('app.badgeLocalTitle')}>
                {t('app.badgeLocal')}
              </span>
            </div>
          </header>

          <div className="reveal" style={reveal(1)}>
            <ToolNav active={tool} activity={toolActivity} onSelect={navigate} />
          </div>

          <main className="main" id="main" tabIndex={-1}>
            {!ocrAvailable && tool.group === 'from-pdf' && (
              <p className="banner banner--warn">{t('ocr.unavailable')}</p>
            )}
            {caps.lowMemory && <p className="banner">{t('compat.lowMemory')}</p>}
            {caps.mobile && tool.group !== 'image' && !readMobileAck() && (
              <p className="banner">{t('compat.mobile.banner')}</p>
            )}

            <section className="hero reveal" style={reveal(1)} aria-labelledby="hero-title">
              <h1 id="hero-title" className="hero__title" key={`title-${tool.id}`}>
                {toolTitle}
              </h1>
              <p className="hero__lede" key={`lede-${tool.id}`}>
                {t(`tool.${tool.id}.lede` as MessageKey)}
              </p>

              {TOOLS.map((each) => {
                const active = each.id === tool.id;
                if (!active && !visited.has(each.id)) return null;
                return (
                  <div key={each.id} className="tool" hidden={!active}>
                    {each.group === 'from-pdf' && (
                      <PdfConvertTool
                        tool={each}
                        active={active}
                        queue={pdfQueue}
                        ocrAvailable={ocrAvailable}
                      />
                    )}
                    {(each.id === 'word-to-pdf' || each.id === 'markdown-to-pdf') && (
                      <DocToPdfTool
                        tool={each}
                        source={each.id === 'word-to-pdf' ? 'word' : 'markdown'}
                        active={active}
                        queue={docQueue}
                      />
                    )}
                    {each.id === 'images-to-pdf' && (
                      <ImagesToPdfTool tool={each} active={active} onActivity={setImageActivity} />
                    )}
                    {isImageTool(each.id) && (
                      <ImageTool
                        tool={each as Tool & { readonly id: ImageToolId }}
                        active={active}
                        mobile={caps.mobile}
                        onActivity={onImageToolActivity}
                      />
                    )}
                  </div>
                );
              })}
            </section>

            <Features tool={tool} />

            <SeoContent tool={tool} description={description} />
          </main>

          <footer className="footer">
            <div className="footer__links">
              <span>{t('footer.license')}</span>
              <a href={SITE.changelog} target="_blank" rel="noopener noreferrer">
                {t('footer.version', { version: SITE.version })}
              </a>
              <a href={SITE.repo} target="_blank" rel="noopener noreferrer">
                {t('footer.source')}
              </a>
              <a href={SITE.issues} target="_blank" rel="noopener noreferrer">
                {t('footer.issues')}
              </a>
            </div>
            <span className="footer__built">{t('footer.builtWith')}</span>
          </footer>

          {dragging && (
            <div className="drop-overlay" aria-hidden="true">
              <div className="drop-overlay__box">
                {t(
                  tool.id === 'images-to-pdf' || tool.group === 'image'
                    ? 'drop.overlay.images'
                    : 'drop.overlay',
                )}
              </div>
            </div>
          )}
          <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
            {toast !== null && (
              <div key={toast.id} className="toast">
                {toast.text}
              </div>
            )}
          </div>
        </div>
      </ShellContext.Provider>
    </CompatGate>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
      />
    </svg>
  );
}
