import type { ExpoConfig } from 'expo/config';
import { BUILD, PULL_REQUEST, VERSION } from './src/version.ts';

/** The test build of a pull request is another app for Android, so it can be installed next to Draf. */
const APP = PULL_REQUEST === null ? { name: 'Draf', id: 'run.draf.app' } : { name: 'Draf PR', id: 'run.draf.app.pr' };
const BACKGROUND = '#0B0B0C';

const font = (family: string, face: string) =>
  `node_modules/@expo-google-fonts/${family.toLowerCase()}/${face}/${family}_${face}.ttf`;

const config: ExpoConfig = {
  name: APP.name,
  slug: 'draf',
  version: VERSION,
  platforms: ['android'],
  orientation: 'portrait',
  backgroundColor: BACKGROUND,
  icon: './assets/icon.png',
  android: {
    package: APP.id,
    versionCode: BUILD,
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
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      // From expo-image-picker. Draf only opens the photo picker of Android, which needs no permission.
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      // From MapLibre, which works without it.
      'android.permission.ACCESS_WIFI_STATE',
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
