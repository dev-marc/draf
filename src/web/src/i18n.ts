import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import nl from './locales/nl.json';

// Always English, with British dates and numbers: only the owner uses this page. Dutch is kept complete, because the
// pages of shared runs use some of the same parts.
export const resources = { en: { translation: en }, nl: { translation: nl } };

void i18n.use(initReactI18next).init({
  resources,
  lng: 'en-GB',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  initAsync: false,
});

export default i18n;
