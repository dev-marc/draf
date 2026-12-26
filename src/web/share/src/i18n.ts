import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import nl from './locales/nl.json';

export const resources = { en: { translation: en }, nl: { translation: nl } };

/** The first language of the browser decides: Dutch, or else English with British numbers. */
export const pageLanguage = (browser: string): string => (/^nl(-|$)/i.test(browser) ? 'nl-NL' : 'en-GB');

/** For screen readers and the tab. The HTML has the English title, for browsers and for chat apps. */
export function describePage(page: 'run' | 'privacy'): void {
  document.documentElement.lang = i18n.language;
  document.title = i18n.t(`page.${page}`);
}

void i18n.use(initReactI18next).init({
  resources,
  lng: pageLanguage(navigator.language),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  initAsync: false,
});

export default i18n;
