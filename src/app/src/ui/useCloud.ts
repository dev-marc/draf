import { useSyncExternalStore } from 'react';
import type { CloudStatus } from '../core/cloud/cloudBackup';
import { cloud } from '../platform/cloud';

/** Draws again when something about the cloud backup changed. */
export function useCloud(): CloudStatus {
  useSyncExternalStore(cloud.subscribe, cloud.changes);
  return cloud.status();
}
