import { AndroidConfig, withAndroidStyles, type ConfigPlugin } from 'expo/config-plugins';

/** The launch window gets the app background instead of the template's placeholder image. */
const withDarkLaunch: ConfigPlugin = (config) =>
  withAndroidStyles(config, (mod) => {
    mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, {
      add: true,
      parent: { name: 'Theme.App.SplashScreen', parent: 'AppTheme' },
      name: 'android:windowBackground',
      value: '@color/activityBackground',
    });
    return mod;
  });

export default withDarkLaunch;
