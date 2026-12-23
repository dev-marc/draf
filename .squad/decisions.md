# Squad Decisions

## Active Decisions

No decisions recorded yet.

## Governance

- All meaningful changes require team consensus
- Document architectural decisions here
- Keep history focused on work, decisions focused on direction

### 2026-12-23: Project brief for Draf
**By:** Marc M. (owner)
**What:**
- Draf is a run tracking app. The name is South African for "run" and, in the Brabant dialect (Netherlands), means going all the way.
- Web front-end in React for statistics and dashboards.
- A run tracking app, separate from the web front-end. Android comes first. Web technologies are an option only if they can keep tracking GPS reliably over a long run (to be verified).
- Backend API in C#, with a PostgreSQL database.
- Runs locally in Docker and must be movable to Azure.
- Data processing, meaning the ingress of incoming runs, uses a serverless architecture.
- The owner has plenty of GPX files to test with.
**Why:** The owner's starting requirements. All members design and build against these.

### 2026-12-23: Owner answers to the architecture proposal
**By:** Marc M. (owner)
**What:**
- The whole backend is serverless, to minimize hosting costs and to scale. Multiple Azure Functions can live in one project. This replaces the proposed API on Container Apps.
- Only the owner uses Draf at first, but it is prepared for multiple accounts.
- The Android app is installed directly as an APK for now.
- The GPX files come from Polar.
- The owner has a design ready for the front-ends. It is not yet shared with the team.
- The tracking app technology is NOT decided: the owner asked about native technologies or a cross-platform framework such as React Native.
**Why:** Owner's answers. The proposal as a whole is not yet approved.

### 2026-12-23: Tracking app technology, test phone, design and GPX test screen
**By:** Marc M. (owner)
**What:**
- The Android tracking app is built with React Native. This replaces the proposed Capacitor.
- The test phone is a Samsung A56.
- The front-end design is `docs/design/style-guide.html`. It is written for "Run Club Zundert" with Dutch interface copy; how that relates to the name Draf is not yet confirmed.
- A testing screen is needed where a GPX file can be uploaded and its stats viewed. It can be used outside the ingress of runs.
**Why:** Owner's answers and requirements. The architecture proposal as a whole is not yet approved.

### 2026-12-23: Name and interface language
**By:** Marc M. (owner)
**What:**
- The app keeps the name Draf. The style guide supplies the look (colours, type, components), not the Run Club Zundert name.
- The front-end is in Dutch. Other languages are added later, so interface text must not be hard-coded.
**Why:** Owner's answers.

### 2026-12-23: Architecture proposal approved
**By:** Marc M. (owner)
**What:** `docs/design/architecture-proposal.md` is approved. The first thing to build is the GPX test screen, running locally. Open questions still listed there keep their proposed defaults until the owner answers them.
**Why:** Owner approval.

### 2026-12-23: Logo colour and route map
**By:** Marc M. (owner)
**What:**
- The logo uses the green header style of the style guide (read as: the DRAF wordmark in lime; awaiting the owner's confirmation on screen).
- The route is plotted on an OpenStreetMap map. This answers open question 12 on the map provider for now.
**Why:** Owner's request after trying the GPX test screen.

### 2026-12-23: Behaviour of POST /api/v1/analyze (proposed by Backend-Developer)
**By:** Backend-Developer (proposed; not approved by the owner)
**What:**
- Added error: 400 {code: invalid_time_zone}. 500 is {code: internal_error}.
- splits[].index is 1-based; splits[].durationS is moving time; the last split may be under 1 km.
- points[].segment is 0-based. Segments are never bridged; a lasting GPS jump also starts a new segment.
- Limits: 20 MiB, 200,000 points, 10,000 segments (413 too_large). Content-Encoding other than identity gives 415.
- Filters: speed above 10 m/s; elevation smoothed (+/-7 s) with 2 m hysteresis; standing still = within 5 m for 10 s or more.
- Plausibility limits (422 invalid_gpx): elapsed over 30 days or distance over 2,000 km; stationary detection has a work budget.
- Bodies over 100 MiB are rejected by the Functions host itself with an empty 500.
**Why:** No reason was given in the proposal.

### 2026-12-23: Logo confirmed, Polar reference accepted, other open questions deferred
**By:** Marc M. (owner)
**What:**
- The lime DRAF wordmark is confirmed. This settles the "awaiting the owner's confirmation on screen" note in the earlier decision "Logo colour and route map".
- Open question 6 of `docs/design/architecture-proposal.md`: the owner said "Polar test is fine", read as accepting the proposed default (Polar's figures are the reference for distance and elevation; a measured course or the Polar watch for the spike). The figures themselves have not been supplied yet.
- The owner will handle the other open questions later. Until then they keep their proposed defaults.
**Why:** Owner's answers to the project status report.

### 2026-12-23: First version of the Android app: record, pause, hold to stop, share GPX
**By:** Marc M. (owner)
**What:**
- Build the tracking app now, in the same style as the web app (`docs/design/style-guide.html`).
- It has a start and a pause button. When paused, the button turns into a stop button that must be held for several seconds to actually stop the activity.
- At first, each activity just gets a download button that opens the Android share intent with the GPX file. No upload or sync yet.

**Coordinator's reading (not stated by the owner):** while paused, the start button resumes and the pause button becomes the hold-to-stop button; "several seconds" is 3 seconds.
**References:** `docs/design/architecture-proposal.md`, `docs/design/style-guide.html`
**Why:** Owner's request.

### 2026-12-23: Build the Android APK in a Docker build container
**By:** Marc M. (owner)
**What:** The Android app is built inside a Docker build container; no JDK or Android SDK is installed on Windows. The owner approved downloading the JDK and the Android SDK into the image and accepting Google's Android SDK licences on his behalf for it. The signing key is kept outside the container and out of git, so that updates install over the existing app without losing runs stored on the phone.
**Why:** Owner's suggestion and approval.

### 2026-12-23: Android app v1 build contract (proposed by Lead)
**By:** Lead (team proposal; not approved by the owner)
**What:** Full contract: `docs/design/android-app-v1.md`.
- App in mobile/, Expo SDK 58 with prebuild, React Native 0.88.2, React 19.3.0; mobile/android/ is generated and gitignored; application id nl.draf.app. Why: native config in one reviewed file; versions bundled by SDK 58.
- GPS: beta expo-location/next (background session + watchPosition, 1 s) behind a LocationSource interface; foreground service type location; no background location permission. Why: free, and fixes reach running JavaScript directly, while the older expo-location task API goes through JobScheduler, which has quotas from Android 16. Fallback: own Kotlin foreground service. Transistorsoft only with owner approval.
- Every fix is written synchronously to SQLite (WAL, synchronous=FULL). After process death the run is shown as paused with a notice; no automatic resume and the gap is not counted.
- Stop only from paused, by a 3 s hold (coordinator's reading of the owner's "several seconds"); assistive technology gets a confirmation dialog. Pause closes the GPX segment; time and distance stand still.
- GPX 1.1 shared through a FileProvider content URI; elevation only when height above sea level is available; fixes worse than 30 m are left out of the export but kept in the database.
- Release APK has no INTERNET permission; Android backup and device transfer are off.
- Tests: Vitest for pure code (node:sqlite), jest-expo for UI, a .NET test parses the generated GPX.
- Not proven: recording with the screen off or after swiping the app away; this needs the Samsung A56.

**References:** Frontend-Developer, Tester, Cloud-Architect, `docs/design/android-app-v1.md`
**Why:** Team proposal by Lead from the Design Review; not an owner decision. Reasons for individual choices are given inline above.

### 2026-12-23: Permanent app ID nl.draf.app
**By:** Marc M. (owner)
**What:** The Android app keeps `nl.draf.app` as its permanent application ID.

**Coordinator's reading (not stated by the owner):** the owner replied "Yes, go ahead" while this was the only open question to him. He can still change it until the first install on the phone.
**Why:** Owner's answer; a later change would leave recorded runs behind in the old app.

### 2026-12-23: Android app v1: implementation choices beyond the build contract (proposed by Frontend-Developer)
**By:** Frontend-Developer (team decision; not approved by the owner). Accepted deviations confirmed by Lead.
**What:**
- `utcOffsetMin` is minutes east of UTC (60 in the Dutch winter).
- `start()` and `resume()` reject when GPS or storage fails; `pause()` and `stop()` never reject. A failed write shows as `saveFailed` and leaves the state unchanged. Stop is refused while fixes are still unsaved, so none are lost.
- Resume turns GPS on first and then writes the new segment, so a refusal leaves the run paused.
- The interruption notice appears only when the run was recording when the app was killed, not when it was already paused.
- The database allows only one unfinished run (partial unique index).
- Fonts are embedded natively through the expo-font plugin. Extra module `src/core/gps.ts`; extra text keys `app.name`, `record.km` and `gpx.name`.
- Extra config plugin `withDarkLaunch.ts` replaces the template's launch image with the app background.
- expo-location is pinned to exactly 58.0.24.

**References:** `docs/design/android-app-v1.md`
**Why:** Choices the build contract left open. Which error message is shown is settled in "Android app v1: contract rulings" below.

### 2026-12-23: How the Android app is tested (proposed by Tester)
**By:** Tester (team decision; not approved by the owner)
**What:**
- UI tests run the real App, controller and SQL store (`node:sqlite`). Only the native packages are replaced, in `mobile/tests/support/native.ts`. A new native call in `src/platform` needs a counterpart there.
- The golden GPX `tests/fixtures/synthetic/app-two-segments.gpx` comes from `mobile/tests/golden/generate.mjs`, a second implementation of section 5 of the contract that must stay independent of `mobile/src`. After a contract change: change the generator, run it, and update `AppGpxTests.cs`.
- GPX comparison ignores indentation, not content or element order.
- The process-kill test proves recovery after a killed process, not after power loss. For power loss only the WAL and synchronous=FULL settings are checked.

**References:** `docs/design/android-app-v1.md`
**Why:** No separate reason was given. The Tester's open question about a wrong first fix is answered by the "lasting jump" rule below.

### 2026-12-23: Android build container, signing key and manifest checks (proposed by Cloud-Architect, revised by Backend-Developer)
**By:** Cloud-Architect; key creation, fingerprint and stricter manifest checks by Backend-Developer (team decision). The owner approved only the container itself, the licence acceptance and a key outside git.
**What:**
- `scripts/build-android.ps1` is the only command needed. It builds the image `draf-android-build` and writes `dist/android/draf.apk` (gitignored).
- Pinned toolchain for Expo SDK 58: Node 24, JDK 17, platform 37.0, build tools 37.0.0 and 36.0.0, NDK 27.1.12297006, CMake 3.22.1. The SDK in the image is read-only: a library that needs another component fails the build until it is added to `docker/android-build/Dockerfile`.
- Two containers: npm and Gradle run without the signing key; a second one without network re-signs the APK with apksigner. The app must not contain any signing configuration.
- The key and its password live in `.draf-signing` in the owner's Windows user folder. The script never replaces them. The owner must back up that folder.
- The first key is only created with `-CreateSigningKey`, which is refused when a fingerprint is recorded or an APK was signed before. Without the switch, a missing key always stops the build. Later builds run without the switch.
- The key fingerprint is recorded in `docker/android-build/signing-certificate.sha256`. It is not secret and must be committed right after the first build. Every build compares the key with it, before building and again on the signed APK.
- A marker file in the signing folder shows that the fingerprint was not recorded yet, so an interrupted first run can be finished with the same key. Without the marker, a key without a recorded fingerprint is refused and the owner compares it by hand (README).
- Script tests must pass `-SigningDir` and `-FingerprintFile` together, so a test never touches the real ones.
- The build fails if the manifest differs from the app design: exact permission list, `allowBackup=false`, not debuggable, `LocationForegroundService` of type location only. A new permission needs a change in both the design and `docker/android-build/sign.sh`.
- `docker/android-build/check-manifest.mjs` also fails the build when: `dataExtractionRules` is missing or does not exclude all 9 domains in both sections (cloud backup and device transfer); a component other than MainActivity or ProfileInstallReceiver is exported; `usesCleartextTraffic` is set. An extra section in the rules file, such as cross-platform-transfer, needs a change in this check too.
- Google's Android CLI in the image runs with `--no-metrics` (through `.androidrc`).
- App constraints: `mobile/package-lock.json` must match `package.json` (npm ci), the app may not use files outside `mobile/`, the application id never changes and `versionCode` never goes down.

**References:** `docker/android-build/README.md`, `docs/design/android-app-v1.md`
**Why:** Updates must install over the old app; another key would force an uninstall, which deletes the runs on the phone. Third-party build code must not reach the key, and nothing for Android is installed on Windows.

### 2026-12-23: Security review of the Android app: APPROVED
**By:** Security-Specialist (team verdict; not an owner decision)
**What:** Approved with no required changes. The review covered the working tree of 2026-12-23 13:17, before the later revision; later changes to logging, sharing, SQL or permissions need a new look.
- Checked in a real container build with a throwaway key (source from before Backend-Developer's edits to five files): exactly the 6 intended permissions, no INTERNET, `allowBackup` false, all 9 domains excluded for cloud backup and device transfer, both location services type location and not exported.
- Setting `DRAF_DEV=1` through `mobile/.env` adds INTERNET, and `sign.sh` then fails the build.
- The npm audit findings (14) come down to plist and minimatch, both build-time only and not in the JavaScript bundle. Do not run `npm audit fix --force` (it proposes Expo 52); wait for an Expo update.
- Not tested on a phone: logcat output, backup/transfer and the share sheet.

**References:** `docs/design/android-app-v1.md`
**Why:** Security review of the app; the build container was reviewed separately.

### 2026-12-23: Android app v1: contract rulings
**By:** Lead (team ruling; not an owner decision). `droppedT` was proposed by Backend-Developer and confirmed by Lead.
**What:** `docs/design/android-app-v1.md` is updated with these rules.
- Phone clock ahead of GPS time: drop at most one early fix per segment, then accept a later one with a higher time. Never drop fixes until GPS time catches up.
- `RecorderState` (recording/paused) has an optional `droppedT`: the time of the fix dropped in the current segment for lying before its start; cleared on RESUME, absent after START. That one dropped fix returns a new state object; it is not stored and does not change lastFix, lastFixAt, distance or point count.
- Recovery closes a segment at max(last t, started_at + (last t - first t)), in both the reducer and the SQL.
- GPS status uses the time of receipt (`ControllerView.lastFixAt`), not the fix's own time.
- Any failed resume puts the location source back to paused.
- Stop takes the place of Pauze; the hint goes above Stop.
- Lasting jump: 5 usable fixes in a row that fit each other but not the last counted point replace that point; the jump itself is not counted. Same idea as OutlierFilter in Draf.Processing. Simulated with a 300 m wrong first fix on an 1800 m run: 2100 m became 1797 m. Remaining error at one fix per second: up to about 50 m.
- Error messages: `STORAGE_UNAVAILABLE` shows only `record.saveFailed`; any other rejection, including location services staying off, shows `record.startFailed`.
- Every segment starts without a row (the series of fixes counted for the lasting-jump rule); while paused an old row may remain in the state, because no fixes are accepted then.

**Accepted limitations:**
- Phone clock behind GPS time: the difference is added to elapsed time after a recovery. Phones normally set their clock automatically, and fixing it needs a stored receipt time.
- A shorter Stop button during the 3-2-1 countdown at very large text is advisory, not blocking.

**References:** `docs/design/android-app-v1.md` (sections 3, 4, 6, 7 and 9)
**Why:** The original clock rule was wrong: with the phone 5 minutes ahead, 299 of 600 fixes were lost; 1 hour ahead, all of them. A wrong first fix must not add distance.

### 2026-12-23: Review outcome, Android build container: APPROVED after one rejection
**By:** Security-Specialist (reviewer; team verdict, not an owner decision)
**What:** Final outcome: APPROVED, no required changes.
- History: built by Cloud-Architect; rejected by Security-Specialist because a missing key was silently replaced by a new one and missing backup rules went unnoticed; revised by Backend-Developer; approved by Security-Specialist. Both points were checked with throwaway keys (18 key cases, none gave a second key).
- Verified: key and password stay out of git, the image, command lines and the build log; the npm/Gradle container never gets the key.
- Accepted limitation: until the fingerprint file is committed, a PC without any trace of the key can only be stopped by the switch and its warning. Commit the file and back up the key folder directly after the first build.
- cross-platform-transfer (Android 16 QPR2) is off: it needs `allowBackup=true` plus an opt-in, and the build rejects both. Not tested on a phone.

**References:** `docker/android-build/`, `scripts/build-android.ps1`
**Why:** The rules that follow from this review are in the build container entry above.

### 2026-12-23: Review outcome, Android app code: APPROVED after two rejections
**By:** Lead (reviewer; team verdict, not an owner decision)
**What:** Final outcome: APPROVED for `mobile/src` and `mobile/jest.config.js`.
- History: built by Frontend-Developer; rejected by Lead (clock differences, GPS status, failed resume, place of Stop); revised by Backend-Developer; rejected again by Lead (lasting jump, error messages, Jest with an empty cache), with the four earlier points cleared; revised by Cloud-Architect; approved by Lead in the third review.
- `clearOldSaveFailure()` is accepted: it does nothing while fixes are unsaved, so it cannot hide that warning.
- The approval covers the code only, not the build container or the APK.

**References:** `docs/design/android-app-v1.md`
**Why:** All clearing conditions are met; the resulting rules are in "Android app v1: contract rulings".

### 2026-12-23: Review outcome, Android app tests: APPROVED after rejection
**By:** Lead (reviewer; team verdict, not an owner decision)
**What:** Final outcome: APPROVED for `mobile/tests` and the A56 checklist.
- History: written by Tester; rejected by Lead in the re-review (missing tests for GPS restart, foreground revival, location services off, session options and a pending session, and no checklist check for a recording that stops early); revised by Security-Specialist; approved by Lead in the third review.
- Breaking each required platform behaviour now makes a test fail, and the checklist script reports the minutes covered.
- Accepted limitation: poor accuracy at the start or end also lowers the minutes covered, as the checklist says.
- Advisory, two small gaps without a test: clearing an old saveFailed when Start fails, and comparing with the previous instead of the first fix in a row.

**References:** `docs/testing/android-a56-checklist.md`
**Why:** All clearing conditions are met.

### 2026-12-23: First real signed APK built; screen-off recording still unproven
**By:** Squad coordinator (status record; not an owner decision)
**What:** The first real signed APK was built on 2026-12-23 with certificate SHA-256 `9c9616bb588d42a73f4dee050aa06ec6986a035439b1c802f54fef8c27a165e2`; recording with the screen off, or after swiping the app away, is unproven until the Samsung A56 test.
**References:** `docker/android-build/signing-certificate.sha256`, `docs/testing/android-a56-checklist.md`
**Why:** Every later APK must carry this certificate to install over the existing app.

### 2026-12-23: Retrospective Android app v1: test the contract before building, prove that checks can fail, phone test before more recording work
**By:** Lead (team decision from the Retrospective; not an owner decision). Lead represented the other members' viewpoints; they were not consulted separately.
**What:** Three actions, to be included by the coordinator in the assignments of the next app slice. No GitHub issues were created.
1. **Tester, during the Design Review of the next app slice, before code:** write at most six worked examples with expected results from what the runner should see, not from the contract's rules. Include wrong or late input and a failed step. Lead resolves every mismatch in the contract first. Done when the examples are in the contract and used as tests.
2. **Frontend-Developer, at the start of the next app slice:** add one `npm run verify` in `mobile/` that runs typecheck, Vitest and Jest with an empty cache. Authors run it before handing over for review. For each new safety check or platform behaviour, the author also shows once that breaking it makes a check fail.
3. **Tester, before more work that builds on recording:** get A56 checklist parts 1, 2, 3, 5 and 6 done and assess the results. Marc has to do the phone steps, so this depends on his time. If part 5 or 6 fails, Lead reconsiders the recording method first. Work that does not depend on recording can continue.

**References:** `docs/design/android-app-v1.md`, `docs/testing/android-a56-checklist.md`
**Why:** The reviews rejected the app twice and the build container once. Root causes:
- The contract was treated as correct. Code and tests both came from its rules, so they shared its mistakes (phone clock ahead of GPS, wrong first fix). The Design Review did not work through bad clocks or bad fixes with numbers.
- Checks were judged on passing for good input, not on failing for bad input (backup check, checklist, platform tests, warm Jest cache).

What worked: independent reviews that reproduced faults and broke the code on purpose.
