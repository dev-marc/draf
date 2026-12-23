import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import nl from './locales/nl.json';

// Add a language: put a <code>.json next to nl.json and register it here.
export const resources = { nl: { translation: nl } };

void i18n.use(initReactI18next).init({
  resources,
  lng: 'nl',
  fallbackLng: 'nl',
  interpolation: { escapeValue: false },
  initAsync: false,
});

export default i18n;
