# Build the Android APK

Only Docker Desktop is needed. Nothing for Android or Java is installed on Windows.

## First build

Only for the very first build ever, from the project folder, in PowerShell:

```powershell
.\scripts\build-android.ps1 -CreateSigningKey
```

This also builds the image and fills the caches, so it takes longer. Then do two things:

1. **Back up the folder `.draf-signing`** in your Windows user folder, and keep the backup private. It holds the signing key (`draf-release.p12`) and its password (`password.txt`).
2. **Commit `docker/android-build/signing-certificate.sha256`.** It holds the fingerprint of the key and is not secret.

If this run stops halfway, run the script again and follow its message. An existing key is never replaced.

## Every next build

```powershell
.\scripts\build-android.ps1
```

The result is `dist\android\draf.apk`: a signed release build for arm64 phones, with the JavaScript embedded. Copy it to the phone and open it there. A new version installs over the old one and keeps the recorded runs.

## The signing key

Android only accepts an update signed with the same key. With another key, the app must be uninstalled first, and that deletes the runs stored on the phone. That is why the script stops when the key is missing or differs from the recorded fingerprint.

**On another PC or in a fresh clone:** restore `.draf-signing` from your backup, then use the normal command. Do not use `-CreateSigningKey`.

### If the fingerprint file is missing

Restore it from git. This also applies when the file is damaged. If it was never committed, delete a damaged file first, then:

1. Run the normal command. It stops and shows the fingerprint of the key in `.draf-signing`.
2. Compare it with `dist\android\certificate-sha256.txt`, which belongs to the last APK that was built.
3. Only if they are the same, copy that file to `docker/android-build/signing-certificate.sha256` and commit it.

If they differ, you have the wrong key: restore the right one from your backup. If the file in `dist` is gone too, the key cannot be checked here. Copy the fingerprint by hand only if you are sure that the folder is the original. The phone refuses an update with a wrong key and keeps the installed app. Never uninstall the app to get around that.

### If the key is lost

Only if there is no backup at all:

1. On the phone, make a backup, copy it to the PC and check that it opens with the password. The next steps delete the runs in the app; restore the backup afterwards.
2. Uninstall the app.
3. On the PC, delete `.draf-signing` if it still exists, `docker/android-build/signing-certificate.sha256` and `dist\android`.
4. Follow "First build" again.

## How it works

1. The app folder `src/app/` is mounted read-only and copied into the container. `npm ci`, `expo prebuild` and Gradle run on that copy, so nothing is written to the source folder.
2. A second container, without network access, signs and checks the APK. The key is only available there, not to npm packages or Gradle plugins. The key is compared with the recorded fingerprint before the build and again on the finished APK.

## Maintenance

- The toolchain versions are pinned in `Dockerfile` for Expo SDK 58 (React Native 0.88). Check them when upgrading Expo.
- The build fails if the APK differs from [`.docs/designs/android-app-v1.md`](../../.docs/designs/android-app-v1.md). `sign.sh` checks the permissions; `check-manifest.mjs` checks that backup and phone-to-phone transfer are off for all data, which components other apps can reach, that no cleartext setting is present, and the type of the location service. Change these lists only together with the design.
- Google's Android CLI, used only to install the SDK in the image, runs with `--no-metrics`.
- To test the script without touching the real key, pass `-SigningDir`, `-FingerprintFile` and `-OutputDir` with temporary paths. The first two only work together.
- The Android SDK in the image is read-only. If Gradle reports a missing SDK component, add it to the `sdkmanager` list in `Dockerfile`.
- npm and Gradle downloads are kept in the Docker volumes `draf-android-npm` and `draf-android-gradle`. Deleting them is safe; the next build downloads everything again.
