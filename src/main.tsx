import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { detectLocale, I18nProvider, loadLocale } from './i18n/index.tsx';
import { ErrorBoundary } from './ui/ErrorBoundary.tsx';
import './styles.css';

const container = document.getElementById('root');
if (container === null) throw new Error('missing #root');

const locale = detectLocale();
const messages = await loadLocale(locale);

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <I18nProvider initialLocale={locale} initialMessages={messages}>
        <App />
      </I18nProvider>
    </ErrorBoundary>
  </StrictMode>,
);
