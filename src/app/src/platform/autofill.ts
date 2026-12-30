import { requireOptionalNativeModule } from 'expo';

/** In modules/autofill. */
const native = requireOptionalNativeModule<{ commit: () => void; cancel: () => void }>('DrafAutofill');

function attempt(action: 'commit' | 'cancel'): void {
  try {
    native?.[action]();
  } catch {
    // Offering to save is an extra: nothing may fail because of it.
  }
}

/**
 * Tells Android what happened to a form with a password. Call it while the fields are still on the screen: Android takes
 * fields that disappear for a form that is done.
 */
export const autofill = {
  /** The password is right and in use. A password manager may now offer to save it. */
  commit: () => attempt('commit'),
  /** The runner left. Nothing in the fields may be saved. */
  cancel: () => attempt('cancel'),
};
