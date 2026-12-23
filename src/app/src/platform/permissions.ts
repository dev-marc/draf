import { Location, LocationAccuracy } from 'expo-location/next';
import { untilActive } from './appState';

export type Readiness = 'ready' | 'noNotifications' | 'locationDenied' | 'servicesOff';

/** Asks for everything recording needs. Without notifications recording still works. */
export async function prepareRecording(): Promise<Readiness> {
  const location = await Location.requestForegroundPermissions();
  if (location.accuracy !== LocationAccuracy.FULL) return 'locationDenied';
  const notifications = await Location.requestNotificationPermissions();
  await untilActive();
  if (!(await Location.enableLocationServices())) return 'servicesOff';
  return notifications.granted ? 'ready' : 'noNotifications';
}
