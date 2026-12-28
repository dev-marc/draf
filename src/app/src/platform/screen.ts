import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';

const TAG = 'recording';

/** Keeps the screen on for as long as `on` is true and Draf is visible. The power button still turns it off. */
export function useScreenOn(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    // It can only fail while Android closes or replaces the screen.
    void activateKeepAwakeAsync(TAG).catch(() => {});
    return () => void deactivateKeepAwake(TAG).catch(() => {});
  }, [on]);
}
