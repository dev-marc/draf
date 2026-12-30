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

Each version has its own branch, such as `v1.4.0/main`; see [ADR 016](../../.docs/adr/adr-016-one-branch-per-version.md). Merging it to `main` starts [`publish-play-store-alpha.yml`](../../.github/workflows/publish-play-store-alpha.yml), which does the rest:

1. The tests run, then the APK and the app bundle (AAB) are built without a cache, signed and checked. The [security checks](#security-checks) must pass too.
2. `draf-<version>.apk`, its checksum, `draf-<version>.aab` and the list of packages (`draf-<version>.cdx.json`) become a [GitHub release](https://github.com/dev-marc/draf/releases).
3. The app goes to the closed test of [Google Play](#google-play), together with the store texts and images that changed.
4. The [Project Website](https://draf.run/) shows the new version and checksum.
5. All but the 5 newest releases are deleted. Their tags stay, so a version can be found back in Git and its number is not used again.

Merging only documentation or the Project Website releases nothing.

**Version:** the name of the branch: `v1.4.0/main` makes 1.4.0. The pull request fails if that version, or a newer one, already exists.

**Build number:** Android uses it to refuse older versions. It is the run number of the workflow plus 2000. Renaming `publish-play-store-alpha.yml` or `build-android-app.yml` starts the run number again at 1, so then raise the 2000 in `build-android-app.yml` above the last build number.

### Set up the signing secrets

Once, by the owner. Nobody else needs the key, and an agent must not do this. First make the environment `Google Play Store`: on GitHub, under **Settings**, **Environments**. Under **Deployment branches and tags**, choose **Selected branches and tags** and add only `main`. Then, in PowerShell, with the [GitHub CLI](https://cli.github.com/) signed in:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\.draf-signing\draf-release.p12")) | gh secret set ANDROID_SIGNING_KEY --env "Google Play Store" --repo dev-marc/draf
```

```powershell
[IO.File]::ReadAllText("$HOME\.draf-signing\password.txt") | gh secret set ANDROID_SIGNING_PASSWORD --env "Google Play Store" --repo dev-marc/draf
```

Keep your own backup of `.draf-signing`: GitHub never shows a secret again. Never add the key as a secret of the whole repository: pull requests could then use it. If the key leaks, there is no way to replace it without every runner uninstalling the app.

### Test a pull request

Every pull request to a version branch or to `main` makes a test app, **Draf PR**. It installs next to the real Draf and cannot see its activities.

1. On the pull request, open **Checks**, then **Build Android App**, then **Summary**. Sign in to GitHub. Under **Artifacts**, download for example `draf-1.4.0-pr12`. It is a zip file, kept for 14 days.
2. Open the zip on your phone and install the APK. The bottom of the settings shows the version and the number of the pull request.

A newer build replaces the older one and keeps its activities. An older build than the one on your phone is refused: push a new commit, because running the old build again keeps its old number. To try real activities, export them in Draf and restore the export in Draf PR.

Draf PR is signed with the public test key of Android projects, so anyone can make an app with the same signature. Install it only from GitHub. Its cloud backup uses the real `cloud.draf.run`, but is separate from that of Draf.

### Google Play

After a merge, GitHub sends the app bundle to the closed test (alpha), and what changed on the store page. Production is only for the owner, by hand in the Play Console: no workflow can do that. [ADR 015](../../.docs/adr/adr-015-github-uploads-to-google-play.md) and [ADR 016](../../.docs/adr/adr-016-one-branch-per-version.md) have the reasons, and [ADR 011](../../.docs/adr/adr-011-app-bundle-and-shared-key-for-google-play.md) those for the signing key. Google can still review each change before it is visible.

Google Play has one store page for all tracks. When Draf is in production, everyone sees a new store page before that version is in production.

**The store page** comes from two folders:

- [`src/store/`](../../src/store/) has a folder for each language with the texts, the release notes and the feature graphic, and one icon for both. These are made by hand.
- [`src/store-images/`](../../src/store-images/) has the phone screens as HTML. The texts, colours and icons come from the app itself, and the browser on GitHub's machine makes PNG files of them. The layout is a copy: change it when a screen of the app changes.

**Build Play Store Assets** draws the images for each pull request. A comment there has the release notes, what changes, and a link to download the images. After the merge, exactly the images of that pull request are sent, or they are drawn again if GitHub no longer has them. To see the images on a PC with Chrome:

```powershell
$env:CHROME = "C:\Program Files\Google\Chrome\Application\chrome.exe"; node scripts/store-images.mjs dist/store
```

Then check them, with the texts, against Google's limits:

```powershell
node scripts/store.mjs check dist/store
```

There are only screens for phones, because Draf is presented as a phone app. Do not change the store page in the Play Console: the next release overwrites that. Google's limits are in [`scripts/store.mjs`](../../scripts/store.mjs).

**Release notes:** each version has new texts in `src/store/<language>/release-notes.txt`, at most 500 characters. The pull request to `main` fails if they are the same as in the last release.

#### Set up the app

**Once, while setting up the app in the [Play Console](https://play.google.com/console):**

1. Make the app with the package name `run.draf.app`. Choose Play App Signing **with your own key**, before the first upload. Do not let Google make a key: runners could then not switch between the two versions without losing their runs. Check in the Play Console until when this choice can be changed.
2. The Play Console gives an encryption key and a command with Google's tool `pepk` to export the key from `.draf-signing\draf-release.p12` (alias `draf`). Run it on your own PC and upload the result. An agent must not do this. Delete the exported file afterwards.
3. Compare the SHA-256 fingerprint of the app signing key in the Play Console with `docker/android-build/signing-certificate.sha256`. They must be the same. If they are not, release nothing.
4. Fill in what Google asks. Useful for that:
   - Privacy policy: `https://draf.run/privacy.html`.
   - Draf has no account, no ads and no tracking.
   - Location: precise, only while recording an activity that the runner started, with a notification. Draf does not ask for location in the background. It uses a foreground service of the type location.
   - Data leaves the phone only if the runner shares an image or a file, turns on the cloud backup or turns on the map. Backups are encrypted on the phone.
5. Set up a closed test and add the addresses of the beta testers. The Play Console says how many testers you need and for how long.

6. **Upload the first version by hand**, because Google's API only works after that. Download `draf-<version>.aab` from the [GitHub release](https://github.com/dev-marc/draf/releases). Never use a file from a pull request: Google refuses a build number that was already used.

#### Give GitHub access

Once, by the owner. An agent must not handle the key. Names in the screens of Google can differ.

1. In the [Google Cloud Console](https://console.cloud.google.com/), make a project and turn on the **Google Play Android Developer API**.
2. Under **IAM & Admin**, **Service Accounts**, make an account without any role in the project. Open it, and under **Keys** make a new key of the type JSON. Your browser downloads it.
3. In the Play Console, under **Users and permissions**, invite the email address of that account. Give it no rights for the whole account, only for the app Draf: view app information, release to testing tracks, and manage the store presence. It does not need the right to release to production.
4. Make the environment `Google Play Store` on GitHub, if it is not there yet; see [Set up the signing secrets](#set-up-the-signing-secrets). **Do this before the key is added.**
5. Add the key, in PowerShell. Use the name of your own file:

   ```powershell
   [IO.File]::ReadAllText("$HOME\Downloads\key.json") | gh secret set GOOGLE_PLAY_KEY --env "Google Play Store" --repo dev-marc/draf
   ```

6. Delete the downloaded file. You can always make a new key.

Never add this key as a secret of the whole repository: pull requests could then read it.

**If the key leaks:** delete it in the Google Cloud Console, under **Keys** of the service account. It stops working. Then make a new one and repeat steps 5 and 6.

#### If an upload fails

The GitHub release and the website are not affected. The log says why.

- **Only the job "Send the store page again" failed:** the testers have the new version, but the store page is still the old one. Solve what the log says and choose **Re-run failed jobs**.
- **"Google is still reviewing an earlier change":** wait until the Play Console shows that the review is done, open the run and choose **Re-run failed jobs**. This works for 14 days after a release. After that, upload the app bundle of the release by hand.
- **"No track alpha":** you made your own closed test. Change `TEST_TRACK` in `scripts/google-play.mjs` to its name in the message.
- **"Already has build …":** a newer version is there. If it says `completed`, nothing has to be done. If it says `draft`, finish or delete that draft in the Play Console, and run the job again. With another status, look at that release in the Play Console first.
- **"With the status halted" or "inProgress":** that release was stopped or given to a part of the users in the Play Console. Finish it there.
- **The release was made, but the job for the closed test was skipped** because the last step of the release failed: upload the app bundle of the release by hand.
- **Another error:** often something is not filled in yet in the Play Console, or the account misses a right.

### If a release fails

The website and the earlier releases stay as they were, unless the release itself was already made. Open the failed run under **Actions**:

- **Something temporary**, such as a download: choose **Re-run failed jobs**. Not **Re-run all jobs**: that refuses a commit that was already released.
- **"Re-run failed jobs" keeps failing on the release itself**, for example because another merge changed a workflow file in the meantime: open the workflow **Publish Play Store (alpha)** and choose **Run workflow** on `main`. That releases the version that was merged last, with the newest code of `main`.
- **A security check stopped it:** see [Security checks](#security-checks).
- **An error in the code:** fix it in a new version, such as `v1.4.1/main`. Merging that makes the release.
- **The release is there but the website is not updated:** run the workflow **Publish Project Website** by hand.
- **A released version is faulty:** release a fix as a new version. Android does not install an older version over a newer one.

## Security checks

A high or critical finding stops a release. [ADR 006](../../.docs/adr/adr-006-security-checks-gate-releases.md) has the rules.

| Check | Workflow | Where you see the findings |
|---|---|---|
| Packages in the app and the Cloud API, with OSV-Scanner | `build-android-app.yml` and `build-cloud-api.yml`, also before a release; `security-scan-packages.yml` for every pull request, and every week for the latest release | In the log of the workflow, and in an issue if a new serious one appears later |
| Draf's own code, with CodeQL | `security-scan-code.yml` | Only you, on GitHub under **Security**, **Code scanning**. Logs show only a number, and issues give no details |

CodeQL can also place a comment on a pull request that adds a new problem. Everyone can read that, but the code is not in the app yet.

The badge **Security Scan Packages** is red if a package in the latest release, or in a newer version that could not be released, stops releases.

**Fix it first:** update the package or the code in a pull request to the version branch. If a package has no fix, or the finding does not matter for Draf, make an exception.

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

- After an exception for a package, open the workflow **Publish Play Store (alpha)** and choose **Run workflow** on `main`. Running the failed job again would still use the old list.
- After an exception for own code, first run the failed job of **Security Scan Code** again. When it passes, run the failed jobs of **Publish Play Store (alpha)** and **Publish Cloud API** again.

GitHub stops weekly workflows after 60 days without activity in the repository. The last runs then have an old date. Turn them on again under **Actions**.

## Build on your own PC

```powershell
.\scripts\build-android.ps1
```

The result is `dist\android\draf.apk`: a signed release build for arm64 phones, with the JavaScript embedded. Next to it is `draf.aab`, which is not meant for uploading. The app calls itself `local`, and the build is not published. Copy it to the phone and open it there. It installs over the current app and keeps the recorded runs, but only with a build number that is not lower than that of the installed app. Take the number from the bottom of the app's settings, for example 12:

```powershell
.\scripts\build-android.ps1 -BuildNumber 12
```

## The watch app

The app for Wear OS is in `src/watch/`, in Kotlin; [ADR 022](../../.docs/adr/adr-022-watch-app-in-kotlin.md) has the reasons. It is not published yet: there is only the
test app "Draf PR", with the public test key. Every pull request builds it too: `draf-watch-<version>-pr<number>` in the workflow **Build Android App**.

Test and build it, only with Docker Desktop:

```powershell
.\scripts\build-watch.ps1
```

The result is `dist\watch\draf-watch.apk`, with pictures of all screens in `dist\watch\screens`.

### Install it on a watch

1. On the watch, open **Settings > About watch > Software information** and tap **Software version** seven times. This turns on the developer options.
2. Connect the watch to the same Wi-Fi as the PC.
3. Open **Settings > Developer options**, turn on **ADB debugging**, then open **Wireless debugging** and turn it on.
4. Once per watch, choose **Pair new device** there. Use the address on that screen, and then type the code of the watch:

   ```powershell
   .\scripts\watch.ps1 -Pair 192.168.1.20:40123
   ```

5. Go back to the main screen of **Wireless debugging**. It has another port:

   ```powershell
   .\scripts\watch.ps1 -Install 192.168.1.20:37123
   ```

Turn **Wireless debugging** off afterwards: it uses battery, and it gives a paired PC access to the watch. A new version keeps the recordings, but only with the same key and a build
number that is not lower. Removing the app deletes them.

### Judge a recording

This shows for each recording how many seconds have a position and how long the longest gap was. It never shows where you were, and leaves nothing on the PC:

```powershell
.\scripts\watch.ps1 -Check 192.168.1.20:37123
```

Also read the lines with `LOOK`. A recording that says `GOOD` but has a second part, without a pause of your own, is not good: Draf was closed in between.

### Change the recording rules

The watch has its own copy of the recording rules of the phone. `tests/fixtures/synthetic/watch-rules.txt` has the results of the phone, and the watch must give the same. After a
change in `src/app/src/core/`, a test of the phone app says that the file is old. Its first lines tell how to update it. Then change `src/watch/` until its tests pass too.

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
4. GitHub Actions runs the same scripts without Docker: `install-sdk.sh` puts the Android SDK on its machine. The key is only on a second, clean machine, where the script that signs has no network (`without-network.sh`). Pull requests use a cache of Gradle; a build that is published does not.

## Maintenance

- The toolchain versions are pinned in `install-sdk.sh`, `Dockerfile` and `.github/actions/android-tools/` for Expo SDK 58 (React Native 0.88). Check them when upgrading Expo.
- The build fails if the APK or the AAB differs from [`.docs/designs/android-app-v1.md`](../../.docs/designs/android-app-v1.md). `sign.sh` checks the permissions; `check-manifest.mjs` checks that backup and phone-to-phone transfer are off for all data, which components other apps can reach, that no cleartext setting is present, and the type of the location service. Change these lists only together with the design.
- Google's Android CLI, used only to install the SDK, runs with `--no-metrics`.
- To test the script without touching the real key, pass `-SigningDir`, `-FingerprintFile` and `-OutputDir` with temporary paths. The first two only work together.
- The Android SDK in the image is read-only. If Gradle reports a missing SDK component, add it to the list in `install-sdk.sh`.
- npm and Gradle downloads are kept in the Docker volumes `draf-android-npm` and `draf-android-gradle`. Deleting them is safe; the next build downloads everything again.
