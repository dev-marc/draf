import * as Battery from 'expo-battery';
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

/** The phone settings of the onboarding, in order. */
export const PHONE_SETTINGS = ['location', 'notifications', 'battery'] as const;
export type PhoneSetting = (typeof PHONE_SETTINGS)[number];

/** Never asks the runner anything. */
export async function isRight(setting: PhoneSetting): Promise<boolean> {
  switch (setting) {
    case 'location':
      return (await Location.getForegroundPermissions()).accuracy === LocationAccuracy.FULL;
    case 'notifications':
      return (await Location.getNotificationPermissions()).granted;
    case 'battery':
      return !(await Battery.isBatteryOptimizationEnabledAsync());
  }
}

/** Shows Android's own question. */
export async function askFor(setting: 'location' | 'notifications'): Promise<void> {
  if (setting === 'location') await Location.requestForegroundPermissions();
  else await Location.requestNotificationPermissions();
}
