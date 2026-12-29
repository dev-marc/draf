/** Where the encrypted cloud backup is stored. */
export const CLOUD_SITE = 'https://cloud.draf.run';
/** The page about privacy, in the language of the app or the browser. */
export const privacyPage = (language: string): string => `https://draf.run/${language.startsWith('nl') ? 'nl/' : ''}privacy.html`;
