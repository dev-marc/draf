import type { ExpoConfig } from 'expo/config';

/** Only the development build talks to Metro. The release app has no network access. */
const isDevelopment = process.env.DRAF_DEV === '1';
const BACKGROUND = '#0B0B0C';

const font = (family: string, face: string) =>
  `node_modules/@expo-google-fonts/${family.toLowerCase()}/${face}/${family}_${face}.ttf`;

const config: ExpoConfig = {
  name: 'Draf',
  slug: 'draf',
  version: '1.1.0',
  platforms: ['android'],
  orientation: 'portrait',
  backgroundColor: BACKGROUND,
  icon: './assets/icon.png',
  android: {
    package: 'nl.draf.app',
    versionCode: 2,
    allowBackup: false,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-foreground.png',
      monochromeImage: './assets/adaptive-monochrome.png',
      backgroundColor: BACKGROUND,
    },
    permissions: ['android.permission.VIBRATE'],
    blockedPermissions: [
      // From expo-secure-store, for a fingerprint check that Draf does not use.
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      ...(isDevelopment ? [] : ['android.permission.INTERNET']),
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
    ],
  },
  plugins: [
    [
      'expo-location',
      {
        isAndroidForegroundServiceEnabled: true,
        isAndroidBackgroundLocationEnabled: false,
        androidForegroundServiceIcon: './assets/notification-icon.png',
      },
    ],
    [
      'expo-font',
      {
        android: {
          fonts: [
            { fontFamily: 'Anton', fontDefinitions: [{ path: font('Anton', '400Regular'), weight: 400 }] },
            {
              fontFamily: 'Archivo',
              fontDefinitions: [
                { path: font('Archivo', '400Regular'), weight: 400 },
                { path: font('Archivo', '500Medium'), weight: 500 },
                { path: font('Archivo', '800ExtraBold'), weight: 800 },
              ],
            },
          ],
        },
      },
    ],
    ['expo-status-bar', { style: 'light' }],
    './plugins/withNoBackup.ts',
    './plugins/withDarkLaunch.ts',
  ],
};

export default config;
