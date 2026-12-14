import { useState } from 'react';
import type { ReactNode } from 'react';
import { useI18n } from '../i18n/index.tsx';
import type { Capabilities } from './capabilities.ts';
import { isSupported } from './capabilities.ts';
import { LanguageSelect } from './LanguageSelect.tsx';
import { Logo } from './Logo.tsx';

const ACK_KEY = 'local-pdf.mobile-ack';

/** 本次会话是否已关闭手机内存提示 */
function readMobileAck(): boolean {
  try {
    return sessionStorage.getItem(ACK_KEY) === '1';
  } catch {
    return false;
  }
}

/** 剪贴板 API 不可用或被拒时的同步降级复制 */
function legacyCopy(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** 缺少必要的浏览器能力时才替换整页。 */
export function CompatGate({
  caps,
  children,
}: {
  readonly caps: Capabilities;
  readonly children: ReactNode;
}) {
  const { t } = useI18n();
  if (isSupported(caps)) return <>{children}</>;
  return (
    <div className="interstitial">
      <div className="interstitial__card">
        <div className="interstitial__top">
          <Logo size={40} />
          <LanguageSelect />
        </div>
        <h1>{t('compat.unsupported.title')}</h1>
        <p>{t('compat.unsupported.body')}</p>
        <p className="interstitial__foot">{t('app.tagline')}</p>
      </div>
    </div>
  );
}

/** 手机用户直接进入工具。大文件提示保留复制链接入口，不再卸载已经选好图片的面板。 */
export function MobileNotice() {
  const { t } = useI18n();
  const [ack, setAck] = useState(readMobileAck);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  if (ack) return null;

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopyState('copied');
    } catch {
      setCopyState(legacyCopy(location.href) ? 'copied' : 'failed');
    }
  };
  const dismiss = (): void => {
    try {
      sessionStorage.setItem(ACK_KEY, '1');
    } catch {
      /* ignore */
    }
    setAck(true);
  };
  return (
    <aside className="banner mobile-notice">
      <span>{t('compat.mobile.banner')}</span>{' '}
      <button className="link" type="button" onClick={copy}>
        {copyState === 'copied' ? t('compat.mobile.copied') : t('compat.mobile.copy')}
      </button>
      <button
        className="btn btn--icon"
        type="button"
        aria-label={t('compat.mobile.dismiss')}
        onClick={dismiss}
      >
        ×
      </button>
      {copyState === 'failed' && (
        <div role="status">
          <div className="mobile-notice__url">{location.href}</div>
          {t('compat.mobile.copyFailed')}
        </div>
      )}
    </aside>
  );
}
