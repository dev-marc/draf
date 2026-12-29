import { uuid } from 'expo';
import { openDatabaseSync } from 'expo-sqlite';
import { createController } from '../core/controller';
import { createSqlRunStore } from '../data/sqlRunStore';
import { locationSource } from './locationSource';

// Module level, so that a run survives when Android creates the screen again.
export const store = createSqlRunStore(openDatabaseSync('draf.db'));

export const newId = (): string => uuid.v4();

export const controller = createController({
  store,
  source: locationSource,
  now: Date.now,
  newRun: (type, gear) => {
    const now = new Date();
    return {
      id: newId(),
      type,
      gear,
      startedAt: now.getTime(),
      utcOffsetMin: -now.getTimezoneOffset(),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  },
});
