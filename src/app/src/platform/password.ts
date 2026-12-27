import { uuid } from 'expo';
import * as Clipboard from 'expo-clipboard';
import * as SecureStore from 'expo-secure-store';
import { createPassword } from '../core/backup';
import type { CloudPasswords } from '../core/ports';

const KEY = 'back-up-password';
/** Backup passwords, by the id of the backup. */
const CLOUD_KEY = 'cloud-backup-password.';

/** On Android these UUIDs come from SecureRandom. */
export const newPassword = (): string => createPassword([uuid.v4(), uuid.v4()]);

/** Null when there is none, and also when Android can no longer decrypt it. */
async function load(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

/** Throws when the password cannot be read back. */
async function save(key: string, password: string): Promise<void> {
  await SecureStore.setItemAsync(key, password);
  if ((await SecureStore.getItemAsync(key)) !== password) throw new Error('password_not_saved');
}

export const loadPassword = (): Promise<string | null> => load(KEY);
export const savePassword = (password: string): Promise<void> => save(KEY, password);

export const cloudPasswords: CloudPasswords = {
  load: (id) => load(CLOUD_KEY + id),
  save: (id, password) => save(CLOUD_KEY + id, password),
  remove: async (id) => {
    // Without its backup it opens nothing.
    await SecureStore.deleteItemAsync(CLOUD_KEY + id).catch(() => {});
  },
};

/** Android hides it in the clipboard preview. */
export const copyPassword = async (password: string): Promise<void> => {
  await Clipboard.setStringAsync(password, { android: { isSensitive: true } });
};
