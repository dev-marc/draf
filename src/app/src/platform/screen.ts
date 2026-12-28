import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';

const TAG = 'recording';

/** Keeps the screen on for as long as `on` is true and Draf is visible. The power button still turns it off. */
export function useScreenOn(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    let isWanted = true;
    // Both can only fail while Android closes or replaces the screen. Turning off may have failed then, and with that tag
    // left behind, turning on would do nothing on the new screen. So always turn off first.
    void deactivateKeepAwake(TAG).catch(() => {}).then(() => (isWanted ? activateKeepAwakeAsync(TAG) : undefined)).catch(() => {});
    return () => {
      isWanted = false;
      void deactivateKeepAwake(TAG).catch(() => {});
    };
  }, [on]);
}
