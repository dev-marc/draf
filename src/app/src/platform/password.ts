import { uuid } from 'expo';
import * as Clipboard from 'expo-clipboard';
import * as SecureStore from 'expo-secure-store';
import { createPassword } from '../core/backup';

const KEY = 'back-up-password';

/** On Android these UUIDs come from SecureRandom. */
export const newPassword = (): string => createPassword([uuid.v4(), uuid.v4()]);

/** Null when there is none, and also when Android can no longer decrypt it. */
export async function loadPassword(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

/** Throws when the password cannot be read back. */
export async function savePassword(password: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, password);
  if ((await SecureStore.getItemAsync(KEY)) !== password) throw new Error('password_not_saved');
}

/** Android hides it in the clipboard preview. */
export const copyPassword = async (password: string): Promise<void> => {
  await Clipboard.setStringAsync(password, { android: { isSensitive: true } });
};
