import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export const HOME = 'https://draf.run/';

export function Frame({ className = '', children }: { className?: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className={`page share ${className}`}>
      <header className="header">
        <h1 className="wordmark">
          <span className="wordmark__text">{t('app.name')}</span>
          <span className="wordmark__bar" aria-hidden="true" />
        </h1>
      </header>
      {children}
    </div>
  );
}
