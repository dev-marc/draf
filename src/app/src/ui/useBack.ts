import { useEffect } from 'react';
import { BackHandler } from 'react-native';

/** The back button or gesture of Android. Not active while another screen is on top of this one. */
export function useBack(onBack: () => void, isActive = true): void {
  useEffect(() => {
    if (!isActive) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack, isActive]);
}
