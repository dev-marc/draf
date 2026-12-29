# Build the Android app

Normally GitHub builds the app; see [Releases](#releases). To build on a PC, only Docker Desktop is needed. Nothing for Android or Java is installed on Windows.

## First build

Only for the very first build ever, from the project folder, in PowerShell:

```powershell
.\scripts\build-android.ps1 -CreateSigningKey
```

This also builds the image and fills the caches, so it takes longer. Then do two things:

1. **Back up the folder `.draf-signing`** in your Windows user folder, and keep the backup private. It holds the signing key (`draf-release.p12`) and its password (`password.txt`).
2. **Commit `docker/android-build/signing-certificate.sha256`.** It holds the fingerprint of the key and is not secret.

If this run stops halfway, run the script again and follow its message. An existing key is never replaced.

## Releases

GitHub Actions builds, signs and publishes the app with [`publish-android-app.yml`](../../.github/workflows/publish-android-app.yml). Merging a pull request that changes the app is enough:

1. The tests run, then the APK and the app bundle (AAB) are built, signed and checked. The [security checks](#security-checks) must pass too.
2. `draf-<version>.apk`, its checksum, `draf-<version>.aab` for [Google Play](#google-play) and the list of packages (`draf-<version>.cdx.json`) become a [GitHub release](https://github.com/dev-marc/draf/releases).
3. The [website](https://draf.run/) shows the new version and checksum.
4. All but the 5 newest releases are deleted. Their tags stay, so a version can be found back in Git and its number is not used again.

Changes to only documentation, tests or the website release nothing.

**Version:** the last number goes up by itself: 1.0.0, 1.0.1, and after 1.0.9 comes 1.0.10. To make the next release 1.3.0, change `SERIES` in `scripts/version.mjs`. `LOWEST` in the same file skips numbers: after 1.3.0 comes 1.3.5.

**Build number:** counts test builds and releases together. Android uses it to refuse older versions. It is the run number of the workflow plus 1000. Renaming `publish-android-app.yml` starts the run number again at 1, so then raise the 1000 above the last build number. Builds up to about 75 are from before the file got this name.

### Set up the signing secrets

Once, by the owner. Nobody else needs the key, and an agent must not do this. In PowerShell, with the [GitHub CLI](https://cli.github.com/) signed in:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\.draf-signing\draf-release.p12")) | gh secret set ANDROID_SIGNING_KEY --repo dev-marc/draf
```

```powershell
[IO.File]::ReadAllText("$HOME\.draf-signing\password.txt") | gh secret set ANDROID_SIGNING_PASSWORD --repo dev-marc/draf
```

Keep your own backup of `.draf-signing`: GitHub never shows a secret again. Anyone who can push a branch to this repository can use the key, so be careful with write access. If the key leaks, there is no way to replace it without every runner uninstalling the app.

### Test a pull request

1. **Export your runs in Draf first**, and keep the file outside the phone. The test build replaces your normal app and works with your real runs.
2. On the pull request, open **Checks**, then **Publish Android App to Project Website/Google Play Store (closed test)**, then **Summary**. Sign in to GitHub. Under **Artifacts**, download for example `draf-1.0.1-pr12.apk`. It is a zip file, kept for 14 days.
3. Open the zip on your phone and install the APK. The bottom of the settings shows the pull request number.

If Android refuses the APK, it was probably built before the version on your phone. Push a new commit to the pull request; running the old build again keeps its old number.

The release you make by merging installs over the test build. If you do not merge, the phone stays on the test build until the next release; going back sooner requires uninstalling, which deletes the runs.

A pull request from a fork gets no APK, because GitHub does not give it the signing key.

### Google Play

After a release, GitHub puts the app bundle in the closed test by itself. The store page and production wait for the owner. [ADR 015](../../.docs/adr/adr-015-github-uploads-to-google-play.md) has the reasons, and [ADR 011](../../.docs/adr/adr-011-app-bundle-and-shared-key-for-google-play.md) those for the signing key. Google can still review each change before it is visible.

| What | When | What the owner does |
|---|---|---|
| Closed test | After each release, as the job **Send to closed testers** of **Publish Android App to Project Website/Google Play Store (closed test)** | Nothing |
| Store page | After a merge that changes images or texts in `src/store/` | Open the run of **Publish Google Play Store Listing** under **Actions**, choose **Review deployments** and approve |
| Production | When the owner wants | Under **Actions**, open **Publish Google Play Production**, choose **Run workflow** on `main`, type the version, such as `1.3.7`, and approve. Google must have given production access first |

**The store page** is in [`src/store/`](../../src/store/): one folder for each language, with the texts, the feature graphic and the screenshots, and one icon for both. Screenshots are shown in the order of their names. There are only screenshots for phones, because Draf is presented as a phone app. For tablets, add the folder `tablet-7-inch` or `tablet-10-inch`. Do not change these in the Play Console: the next approved upload overwrites that. Google's limits are in [`scripts/store.mjs`](../../scripts/store.mjs), and only PNG files are accepted. Check them with:

```powershell
node scripts/store.mjs check
```

A merge can change both the app and the store page. Google reviews one change at a time, so approve the store page only after the closed test is through its review. Otherwise the second one stops, and has to be run again.

**Release notes:** each pull request that makes a release has new texts in `src/store/<language>/release-notes.txt`, at most 500 characters. The pull request fails if they are the same as in the last release.

A comment on the pull request shows the release notes and which images and texts change.

#### Set up the app

**Once, while setting up the app in the [Play Console](https://play.google.com/console):**

1. Make the app with the package name `run.draf.app`. Choose Play App Signing **with your own key**, before the first upload. Do not let Google make a key: runners could then not switch between the two versions without losing their runs. Check in the Play Console until when this choice can be changed.
2. The Play Console gives an encryption key and a command with Google's tool `pepk` to export the key from `.draf-signing\draf-release.p12` (alias `draf`). Run it on your own PC and upload the result. An agent must not do this. Delete the exported file afterwards.
3. Compare the SHA-256 fingerprint of the app signing key in the Play Console with `docker/android-build/signing-certificate.sha256`. They must be the same. If they are not, release nothing.
4. Fill in what Google asks. Useful for that:
   - Privacy policy: `https://draf.run/privacy.html`.
   - Draf has no account, no ads and no tracking.
   - Location: precise, only while recording an activity that the runner started, with a notification. Draf does not ask for location in the background. It uses a foreground service of the type location.
   - Data leaves the phone only if the runner shares a run, turns on the cloud backup or turns on the map. Shared runs and backups are encrypted on the phone.
5. Set up a closed test and add the addresses of the beta testers. The Play Console says how many testers you need and for how long.

6. **Upload the first version by hand**, because Google's API only works after that. Download `draf-<version>.aab` from the [GitHub release](https://github.com/dev-marc/draf/releases). Never use a file from a pull request: Google refuses a build number that was already used.

#### Give GitHub access

Once, by the owner. An agent must not handle the key. Names in the screens of Google can differ.

1. In the [Google Cloud Console](https://console.cloud.google.com/), make a project and turn on the **Google Play Android Developer API**.
2. Under **IAM & Admin**, **Service Accounts**, make an account without any role in the project. Open it, and under **Keys** make a new key of the type JSON. Your browser downloads it.
3. In the Play Console, under **Users and permissions**, invite the email address of that account. Give it no rights for the whole account, only for the app Draf: view app information, release to testing tracks, release to production, and manage the store presence.
4. On GitHub, under **Settings**, **Environments**, make two environments. **Do this before the key is added**:
   - `google-play-test`: under **Deployment branches and tags**, allow only the branch `main`.
   - `google-play`: the same, and under **Required reviewers** add yourself. Leave **Prevent self-review** off.
5. Add the key to both, in PowerShell. Use the name of your own file:

   ```powershell
   [IO.File]::ReadAllText("$HOME\Downloads\key.json") | gh secret set GOOGLE_PLAY_KEY --env google-play-test --repo dev-marc/draf
   ```

   ```powershell
   [IO.File]::ReadAllText("$HOME\Downloads\key.json") | gh secret set GOOGLE_PLAY_KEY --env google-play --repo dev-marc/draf
   ```

6. Delete the downloaded file. You can always make a new key.

Never add this key as a secret of the whole repository: pull requests could then read it. Without the key, a release works as usual and the upload is skipped.

**If the key leaks:** delete it in the Google Cloud Console, under **Keys** of the service account. It stops working. Then make a new one and repeat steps 5 and 6.

#### If an upload fails

The GitHub release and the website are not affected, and nothing changed in Google Play. The log says why.

- **"Google is still reviewing an earlier change":** wait until the Play Console shows that the review is done, open the run and choose **Re-run failed jobs**. This works for 14 days after a release. After that, upload the app bundle of the release by hand.
- **"No track alpha":** you made your own closed test. Change `TEST_TRACK` in `scripts/google-play.mjs` to its name in the message.
- **"Already has build …":** a newer version is there. If it says `completed`, nothing has to be done. If it says `draft`, finish or delete that draft in the Play Console, and run the job again. With another status, look at that release in the Play Console first.
- **"With the status halted" or "inProgress":** that release was stopped or given to a part of the users in the Play Console. Finish it there.
- **The release was made, but the job for the closed test was skipped** because the last step of the release failed: upload the app bundle of the release by hand.
- **The store page must be compared again**, for example after you rejected a change: run **Publish Google Play Store Listing** by hand.
- **The badge in the README shows an older version:** GitHub keeps images for a while. If it stays, run **Publish Project Website** by hand. The badge shows what was sent, also while Google is still reviewing it. After a release in the Play Console by hand, it does not change.
- **Another error:** often something is not filled in yet in the Play Console, or the account misses a right.

### If a release fails

The website and the earlier releases stay as they were, unless the release itself was already made. Open the failed run under **Actions**:

- **Something temporary**, such as a download: choose **Re-run failed jobs**. Not **Re-run all jobs**: that refuses a commit that was already released.
- **"Re-run failed jobs" keeps failing on the release itself**, for example because another merge changed a workflow file in the meantime: open the workflow **Publish Android App to Project Website/Google Play Store (closed test)** and choose **Run workflow** on `main`. That releases the newest code.
- **A security check stopped it:** see [Security checks](#security-checks).
- **An error in the code:** fix it in a new pull request. Merging that makes the release.
- **The release is there but the website is not updated:** run the workflow **Publish Project Website** by hand.
- **A released version is faulty:** merge a fix. Android does not install an older version over a newer one.

## Security checks

A high or critical finding stops a release. [ADR 006](../../.docs/adr/adr-006-security-checks-gate-releases.md) has the rules.

| Check | Workflow | Where you see the findings |
|---|---|---|
| Packages in the app, with OSV-Scanner | `publish-android-app.yml` before a release; `security-scan-packages.yml` every week for the latest release | In the log of the workflow, and in an issue if a new serious one appears later |
| Draf's own code, with CodeQL | `security-scan-code.yml` | Only you, on GitHub under **Security**, **Code scanning**. Logs show only a number, and issues give no details |

CodeQL can also place a comment on a pull request that adds a new problem. Everyone can read that, but the code is not in the app yet.

The badge **Security Scan Packages** is red if a package in the latest release, or in a newer version that could not be released, stops releases.

**Fix it first:** update the package or the code in a normal pull request. If a package has no fix, or the finding does not matter for Draf, make an exception.

**Exception for a package:** add it to `.github/security-exceptions.json` in a pull request. Everyone can read the reason. The end date is at most 90 days away; after that, the finding stops releases again.

```json
[
  {
    "id": "GHSA-xxxx-xxxx-xxxx",
    "package": "example-parser",
    "reason": "Draf uses this package only while building. It is not in the app on your phone.",
    "until": "2027-03-01"
  }
]
```

For an Android library, `package` is `group:name`.

**Exception for own code:** dismiss the alert on GitHub, with a reason and an end date in the comment: `Cannot be reached, until 2027-03-01`. The end date is at most 90 days after you dismiss it. This also applies to **False positive**: ADR 006 has no exceptions without an end date.

**Then release:**

- After an exception for a package, open the workflow **Publish Android App to Project Website/Google Play Store (closed test)** and choose **Run workflow** on `main`. Running the failed job again would still use the old list.
- After an exception for own code, first run the failed job of **Security Scan Code** again. When it passes, run the failed jobs of **Publish Android App to Project Website/Google Play Store (closed test)** again.

GitHub stops weekly workflows after 60 days without activity in the repository. The last runs then have an old date. Turn them on again under **Actions**.

## Build on your own PC

```powershell
.\scripts\build-android.ps1
```

The result is `dist\android\draf.apk`: a signed release build for arm64 phones, with the JavaScript embedded. Next to it is `draf.aab`, which is not meant for uploading. The app calls itself `local`, and the build is not published. Copy it to the phone and open it there. It installs over the current app and keeps the recorded runs, but only with a build number that is not lower than that of the installed app. Take the number from the bottom of the app's settings, for example 12:

```powershell
.\scripts\build-android.ps1 -BuildNumber 12
```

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

1. On the phone, export the runs, copy the file to the PC and check that it opens. The next steps delete the runs in the app; restore the export afterwards.
2. Uninstall the app.
3. On the PC, delete `.draf-signing` if it still exists, `docker/android-build/signing-certificate.sha256` and `dist\android`.
4. Follow "First build" again, then replace both secrets at GitHub; see [Set up the signing secrets](#set-up-the-signing-secrets). Commit the new fingerprint and put it on the website in `src/site/install.html` and `src/site/nl/install.html`. If Draf is in Google Play, that version keeps the old key.

## How it works

1. The app folder `src/app/` is mounted read-only and copied into the container. `npm ci`, `expo prebuild` and Gradle run on that copy, so nothing is written to the source folder.
2. A second container, without network access, signs and checks the APK and the AAB. The key is only available there, not to npm packages or Gradle plugins. Both files must have the recorded fingerprint, the expected version and the same permissions and manifest. On a PC, the key is also compared before the build.
3. The build also lists the packages in the app: the npm packages from `package-lock.json` that are not only for development, and the Android libraries from Gradle (`libraries.gradle`). `sbom.mjs` turns them into an SBOM.
4. GitHub Actions uses the same two containers. It passes the key only to the second one, after the first has stopped.

## Maintenance

- The toolchain versions are pinned in `Dockerfile` for Expo SDK 58 (React Native 0.88). Check them when upgrading Expo.
- The build fails if the APK or the AAB differs from [`.docs/designs/android-app-v1.md`](../../.docs/designs/android-app-v1.md). `sign.sh` checks the permissions; `check-manifest.mjs` checks that backup and phone-to-phone transfer are off for all data, which components other apps can reach, that no cleartext setting is present, and the type of the location service. Change these lists only together with the design.
- Google's Android CLI, used only to install the SDK in the image, runs with `--no-metrics`.
- To test the script without touching the real key, pass `-SigningDir`, `-FingerprintFile` and `-OutputDir` with temporary paths. The first two only work together.
- The Android SDK in the image is read-only. If Gradle reports a missing SDK component, add it to the `sdkmanager` list in `Dockerfile`.
- npm and Gradle downloads are kept in the Docker volumes `draf-android-npm` and `draf-android-gradle`. Deleting them is safe; the next build downloads everything again.
