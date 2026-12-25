import { useState } from 'react';
import { store } from '../platform/recorder';

function storedChoice(): boolean {
  try {
    return store.alwaysShowsMap();
  } catch {
    return false;
  }
}

export type MapChoice = {
  always: boolean;
  setAlways: (on: boolean) => void;
  /** Whether the app may contact OpenStreetMap now. */
  allowed: boolean;
  /** Only for this visit to the activity. */
  allow: () => void;
};

export function useMapChoice(): MapChoice {
  const [always, setStored] = useState(storedChoice);
  const [asked, setAsked] = useState(false);
  return {
    always,
    setAlways: (on) => {
      setStored(on);
      try {
        store.setAlwaysShowsMap(on);
      } catch {
        // Storage is full: the choice then lasts for this visit.
      }
    },
    allowed: always || asked,
    allow: () => setAsked(true),
  };
}
