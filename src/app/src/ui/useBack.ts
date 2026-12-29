import { useEffect } from 'react';
import { BackHandler } from 'react-native';

/** The back button or gesture of Android. */
export function useBack(onBack: () => void): void {
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);
}
