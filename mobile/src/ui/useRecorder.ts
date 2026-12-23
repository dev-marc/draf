import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { elapsedMs } from '../core/recorder';
import { onAppActive } from '../platform/appState';
import { controller } from '../platform/recorder';

const snapshot = () => ({ view: controller.view(), now: Date.now() });

/** The recorder and the time, updated every second while recording and visible. */
export function useRecorder() {
  const [current, setCurrent] = useState(snapshot);

  useEffect(() => {
    // Recording goes on in the background, but drawing there only costs battery.
    const refresh = () => {
      if (AppState.currentState !== 'background') setCurrent(snapshot());
    };
    refresh();
    const unsubscribe = controller.subscribe(refresh);
    const removeListener = onAppActive(refresh);
    return () => {
      unsubscribe();
      removeListener();
    };
  }, []);

  useEffect(() => {
    const { state } = current.view;
    if (state.phase !== 'recording') return;
    const untilNextSecond = 1000 - (elapsedMs(state, Date.now()) % 1000);
    const timer = setTimeout(() => {
      if (AppState.currentState !== 'background') setCurrent(snapshot());
    }, untilNextSecond);
    return () => clearTimeout(timer);
  }, [current]);

  return current;
}
