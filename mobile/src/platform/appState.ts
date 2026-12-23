import { AppState } from 'react-native';

export function onAppActive(listener: () => void): () => void {
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') listener();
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
