import { AppState } from 'react-native';

export function onAppActive(listener: () => void): () => void {
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') listener();
  });
  return () => subscription.remove();
}

/** Calls it when the app is no longer visible, and when it is visible again. */
export function onAppVisible(listener: (isVisible: boolean) => void): () => void {
  const subscription = AppState.addEventListener('change', (state) => {
    if (state !== 'inactive') listener(state === 'active');
  });
  return () => subscription.remove();
}

/** A location service can only start while the app is visible, so not during a system dialog. */
export function untilActive(): Promise<void> {
  if (AppState.currentState !== 'background') return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = onAppActive(() => {
      unsubscribe();
      resolve();
    });
  });
}
