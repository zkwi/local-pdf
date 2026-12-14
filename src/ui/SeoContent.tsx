import { memo, useMemo } from 'react';
import type { CSSProperties } from 'react';
import { useI18n } from '../i18n/index.tsx';
import type { MessageKey } from '../i18n/index.tsx';
import { SITE } from '../site.ts';
import { pageUrl } from './seo.ts';
import type { Tool, ToolId } from './tools.ts';
import { DEFAULT_OPTIONS } from '../core/contracts/options.ts';

/** 只共用操作相同的步骤，不能让合并图片的用户误以为输出会自动 OCR。 */
const STEPS: Record<ToolId, readonly [string, string, string]> = {
  'pdf-to-word': ['1', '2', '3'],
  'pdf-to-markdown': ['1', 'md.2', 'md.3'],
  'pdf-to-images': ['pdfImages.1', 'pdfImages.2', 'pdfImages.3'],
  'word-to-pdf': ['topdf.1', 'topdf.2', 'topdf.3'],
  'markdown-to-pdf': ['write.1', 'write.2', 'write.3'],
  'images-to-pdf': ['merge.1', 'merge.2', 'merge.3'],
  'compress-images': ['image.1', 'image.2', 'image.3'],
  'convert-images': ['image.1', 'convert.2', 'image.3'],
  'resize-images': ['image.1', 'resize.2', 'image.3'],
};

function questions(group: string, ...indices: number[]) {
  const prefix = group ? 'seo.faq.' + group + '.' : 'seo.faq.';
  return indices.map((n) => ({
    q: (prefix + 'q' + n) as MessageKey,
    a: (prefix + 'a' + n) as MessageKey,
  }));
}

const common = questions('', 2, 1, 5);
const images = questions('image', 2, 6, 5, 1);
const FAQ = {
  'pdf-to-word': questions('', 1, 2, 3, 4, 5, 6),
  'pdf-to-markdown': [...questions('md', 1, 2), ...questions('', 3, 6, 2, 1)],
  'pdf-to-images': questions('pdfImages', 1, 2, 3, 4, 5, 6),
  'word-to-pdf': [...questions('docx', 1, 2), ...questions('text', 1), ...common],
  'markdown-to-pdf': [...questions('write', 1, 2), ...questions('text', 1), ...common],
  'images-to-pdf': [...questions('merge', 1, 2, 3), ...common],
  'compress-images': questions('image', 4, 3, 2, 6, 5, 1),
  'convert-images': [...questions('convert', 1, 2), ...images],
  'resize-images': [...questions('resize', 1, 2), ...images],
};

interface SeoContentProps {
  readonly tool: Tool;
  readonly description: string;
}

/**
 * 工具下方给搜索引擎和第一次来的访客看的正文：怎么用、为什么本地、常见问题，
 * 外加 schema.org 的 WebApplication + FAQPage 结构化数据（跟随当前工具与语言）。
 * 四种语言的静态页也复用此组件，保证可见内容和结构化数据一致。
 */
export const SeoContent = memo(function SeoContent({ tool, description }: SeoContentProps) {
  const { t, locale } = useI18n();
  const faq = useMemo(
    () =>
      FAQ[tool.id].map(({ q, a }) => ({
        q: t(q),
        a: t(a, { limit: DEFAULT_OPTIONS.maxPages }),
      })),
    [t, tool.id],
  );
  const steps = STEPS[tool.id].map((key) => t(('seo.how.' + key) as MessageKey));
  const whyKey: MessageKey =
    tool.group === 'image'
      ? 'seo.why.image'
      : tool.id === 'pdf-to-images'
        ? 'seo.why.pdfImages'
        : 'seo.why.body';

  const jsonLdHtml = useMemo(() => {
    const url = pageUrl(tool, locale);
    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          '@id': url + '#tool',
          name: t(`tool.${tool.id}.title` as MessageKey) + ' · Local PDF',
          url,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Any',
          browserRequirements: 'Requires JavaScript and WebAssembly',
          description,
          inLanguage: locale,
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          license: 'https://opensource.org/licenses/MIT',
          softwareVersion: SITE.version,
          sameAs: SITE.repo,
        },
        {
          '@type': 'FAQPage',
          '@id': url + '#faq',
          inLanguage: locale,
          about: { '@id': url + '#tool' },
          mainEntity: faq.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        },
      ],
    };
    return JSON.stringify(jsonLd).replace(/</g, '\\u003c');
  }, [description, faq, locale, t, tool]);

  return (
    <div className="content reveal" style={{ '--i': 4 } as CSSProperties}>
      <section className="seo seo--steps">
        <h2>{t('seo.how.title')}</h2>
        <ol className="steps">
          {steps.map((step, i) => (
            <li key={i}>
              <span className="steps__num" aria-hidden="true">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="seo seo--why">
        <h2>{t('seo.why.title')}</h2>
        <p>{t(whyKey)}</p>
      </section>

      <section className="seo seo--faq" id="faq">
        <h2>{t('seo.faq.title')}</h2>
        <div className="faq">
          {faq.map((f, i) => (
            <details key={i} className="faq__item" open={i === 0}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml }} />
    </div>
  );
});
