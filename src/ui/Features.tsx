import { memo } from 'react';
import type { CSSProperties } from 'react';
import { useI18n } from '../i18n/index.tsx';
import type { MessageKey } from '../i18n/index.tsx';
import type { Tool, ToolId } from './tools.ts';

/** 首尾共用本地处理、免费开源两张卡，中间两张说明当前工具。 */
type Item = keyof typeof ICONS;
const ITEMS: Record<ToolId, readonly [Item, Item]> = {
  'pdf-to-word': ['editable', 'ocr'],
  'pdf-to-markdown': ['markdown', 'ocr'],
  'pdf-to-images': ['pdfImages', 'pdfRange'],
  'word-to-pdf': ['vector', 'word'],
  'markdown-to-pdf': ['vector', 'write'],
  'images-to-pdf': ['pages', 'compose'],
  'compress-images': ['shrink', 'batch'],
  'convert-images': ['formats', 'batch'],
  'resize-images': ['sizing', 'batch'],
};

export const Features = memo(function Features({ tool }: { readonly tool: Tool }) {
  const { t } = useI18n();
  const items: Item[] = ['local', ...ITEMS[tool.id], 'free'];
  return (
    <section
      className="features reveal"
      style={{ '--i': 2 } as CSSProperties}
      aria-labelledby="features-title"
    >
      <h2 id="features-title" className="eyebrow">
        {t('features.label')}
      </h2>
      <ul className="features__list">
        {items.map((item, index) => (
          <li key={item} className="features__item" style={{ '--i': index } as CSSProperties}>
            <span className="features__icon" aria-hidden="true">
              {ICONS[item]}
            </span>
            <div>
              <h3 className="features__title">{t(`features.${item}.title` as MessageKey)}</h3>
              <p className="features__body">{t(`features.${item}.body` as MessageKey)}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
});

const icons = {
  local: (
    <svg viewBox="0 0 24 24">
      <path d="M12 3 4.5 6v5.2c0 4.6 3.2 8.4 7.5 9.8 4.3-1.4 7.5-5.2 7.5-9.8V6L12 3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  ),
  editable: (
    <svg viewBox="0 0 24 24">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </svg>
  ),
  ocr: (
    <svg viewBox="0 0 24 24">
      <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
      <path d="M8 9h8M8 12h8M8 15h5" />
    </svg>
  ),
  pdfImages: (
    <svg viewBox="0 0 24 24">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="m21 16-5-5-8 8" />
    </svg>
  ),
  pdfRange: (
    <svg viewBox="0 0 24 24">
      <rect x="4" y="3" width="12" height="15" rx="2" />
      <path d="M8 21h10a2 2 0 0 0 2-2V7" />
      <path d="M8 8h4M8 12h4" />
    </svg>
  ),
  free: (
    <svg viewBox="0 0 24 24">
      <path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" />
    </svg>
  ),
  vector: (
    <svg viewBox="0 0 24 24">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 9h10M7 13h6" />
      <path d="M15 15v5M13 17.5h4" />
    </svg>
  ),
  shrink: (
    <svg viewBox="0 0 24 24">
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <path d="M9 9h6v6H9z" />
      <path d="M3 3l6 6M21 3l-6 6M3 21l6-6M21 21l-6-6" />
    </svg>
  ),
  batch: (
    <svg viewBox="0 0 24 24">
      <rect x="7" y="3" width="14" height="14" rx="2" />
      <path d="M3 7v12a2 2 0 0 0 2 2h12" />
      <path d="M11 10h6M14 7v6" />
    </svg>
  ),
  compose: (
    <svg viewBox="0 0 24 24">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <path d="M17.5 14v7M14 17.5h7" />
    </svg>
  ),
};

const ICONS = {
  ...icons,
  markdown: icons.editable,
  word: icons.editable,
  write: icons.editable,
  pages: icons.pdfImages,
  formats: icons.pdfImages,
  sizing: icons.shrink,
};
