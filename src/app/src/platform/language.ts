import { I18nManager } from 'react-native';
import type { Language } from '../core/ports';
import i18n from '../i18n';
import { store } from './recorder';

/** Also decides how dates and numbers look. */
const LOCALES: Record<Language, string> = { en: 'en-GB', nl: 'nl-NL' };

/** Android gives for example "nl_NL". Everything but Dutch becomes English. */
const phoneLanguage = (): Language =>
  /^nl(?![a-z])/i.test(I18nManager.getConstants().localeIdentifier ?? '') ? 'nl' : 'en';

function storedLanguage(): Language | null {
  try {
    return store.language();
  } catch {
    return null;
  }
}

/** Before the first screen: the choice of the runner, or else the language of the phone. */
export const startLanguage = (): void => {
  void i18n.changeLanguage(LOCALES[storedLanguage() ?? phoneLanguage()]);
};

/** Works at once. Returns whether the choice was stored too. */
export function chooseLanguage(language: Language): boolean {
  void i18n.changeLanguage(LOCALES[language]);
  try {
    store.setLanguage(language);
    return true;
  } catch {
    return false;
  }
}
