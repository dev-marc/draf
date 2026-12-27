export const SHARE_SITE = 'https://share.draf.run';
/** The page about privacy, in the language of the app or the browser. */
export const privacyPage = (language: string): string => `https://draf.run/${language.startsWith('nl') ? 'nl/' : ''}privacy.html`;

/** The part after # never leaves the browser, so the server does not get the key. */
export const shareLink = (id: string, key: string): string => `${SHARE_SITE}/#${id}.${key}`;

/** Of 16 and 32 random bytes. */
const HASH = /^#([\w-]{22})\.([\w-]{43})$/;

/** Null when the link is incomplete. */
export function parseShareHash(hash: string): { id: string; key: string } | null {
  const match = HASH.exec(hash);
  return match ? { id: match[1]!, key: match[2]! } : null;
}

export const toBase64Url = (base64: string): string =>
  base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
