import { memo, useMemo } from 'react';
import type { CSSProperties } from 'react';
import { useI18n } from '../i18n/index.tsx';
import type { MessageKey } from '../i18n/index.tsx';
import { SITE } from '../site.ts';
import type { Tool, ToolGroup } from './tools.ts';

const FAQ_COUNT = 6;
const STEP_COUNT = 3;
const SITE_URL = 'https://localpdfconverter.com/';

type Variant = ToolGroup | 'pdf-to-images';

interface SeoContentProps {
  readonly tool: Tool;
  readonly description: string;
}

/**
 * 工具下方给搜索引擎和第一次来的访客看的正文：怎么用、为什么本地、常见问题，
 * 外加 schema.org 的 WebApplication + FAQPage 结构化数据（跟随当前工具与语言）。
 * index.html 及 prerender 生成的各工具静态页有一份英文静态版给不跑 JS 的爬虫。
 */
export const SeoContent = memo(function SeoContent({ tool, description }: SeoContentProps) {
  const { t, locale } = useI18n();
  const variant: Variant = tool.id === 'pdf-to-images' ? 'pdf-to-images' : tool.group;

  // 图片工具和 PDF 转图片各自有专属问答；其余 PDF 文档转换共用一套
  const faq = useMemo(() => {
    const faqPrefix =
      variant === 'image'
        ? 'seo.faq.image.'
        : variant === 'pdf-to-images'
          ? 'seo.faq.pdfImages.'
          : 'seo.faq.';
    return Array.from({ length: FAQ_COUNT }, (_, i) => ({
      q: t(`${faqPrefix}q${i + 1}` as MessageKey),
      a: t(`${faqPrefix}a${i + 1}` as MessageKey),
    }));
  }, [t, variant]);

  // 三步说明按工具变体分四套：PDF 转图片不再说"下载 Word 或 Markdown"
  const steps = useMemo(() => {
    const prefix = {
      'from-pdf': 'seo.how',
      'pdf-to-images': 'seo.how.pdfImages',
      'to-pdf': 'seo.how.topdf',
      image: 'seo.how.image',
    }[variant];
    return Array.from({ length: STEP_COUNT }, (_, i) => t(`${prefix}.${i + 1}` as MessageKey));
  }, [t, variant]);

  const whyKey: MessageKey =
    variant === 'image'
      ? 'seo.why.image'
      : variant === 'pdf-to-images'
        ? 'seo.why.pdfImages'
        : 'seo.why.body';

  const jsonLdHtml = useMemo(() => {
    const url = tool.slug === '' ? SITE_URL : `${SITE_URL}${tool.slug}`;
    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          name: 'Local PDF',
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
          mainEntity: faq.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        },
      ],
    };
    return JSON.stringify(jsonLd).replace(/</g, '\\u003c');
  }, [description, faq, locale, tool.slug]);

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

      <section className="seo seo--faq">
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
