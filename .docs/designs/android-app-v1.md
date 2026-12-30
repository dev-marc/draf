# Draf Android app v1: build contract

**Status:** Team proposal from the Design Review of 2026-12-23 (facilitator Lead; the Lead represented the other members' viewpoints). Not owner decisions, except where marked **[owner]**.
**Scope [owner]:** same style; Start and Pause; while paused, Pause becomes a Stop button that must be held several seconds; per activity a download button that shares the GPX file.
**Coordinator's reading (not owner-stated):** while paused, Start resumes; the hold is 3 seconds (2 seconds since version 1.0.0, decided by the owner).

## 1. Folder, toolchain, build

| Choice | Value | Reason |
|---|---|---|
| Folder | `src/app/`, own `package.json` and lockfile (npm); no workspace link with `src/web/` | React versions differ (web 19.3.1, app 19.3.0) |
| Framework | **Expo with prebuild.** Not bare, not Expo Go | Native config stays in one reviewed file. Cost: native changes need a config plugin |
| Versions | **Expo SDK 58** (`expo ~58.1.5`), **React Native 0.88.2**, **React 19.3.0**, TypeScript ~6.0.3, Node 22.13+ | The set SDK 58 bundles. Do not take npm `latest` (React Native 0.89.1). Compile SDK 37, target SDK 36 |
| Native project | `src/app/android/` comes from `npx expo prebuild --platform android --clean` and is **gitignored** (`src/app/.gitignore`) | Never edit it; use `src/app/app.config.ts` and `src/app/plugins/` |
| Application id | `run.draf.app`, label `Draf`. Until 1.3.5 it was `nl.draf.app` | Changing it makes Android treat it as a different app |
| APK [owner: container build] | Signed release APK, stable key outside git. GitHub Actions builds releases and test APKs ([ADR 005](../adr/adr-005-build-and-sign-in-github-actions.md)). Since 1.2.0 there is also an app bundle for Google Play, with the same key and the same checks ([ADR 011](../adr/adr-011-app-bundle-and-shared-key-for-google-play.md)) | Prebuild signs release with the **debug** key by default, so the build must override it and check the certificate with `apksigner` |

Packages: `expo-location`, `expo-task-manager` (required peer of expo-location; otherwise unused), `expo-sqlite`, `expo-file-system`, `expo-sharing`, `expo-font`, `expo-keep-awake`, `expo-status-bar`, `react-native-safe-area-context`, `i18next`, `react-i18next`, `@expo-google-fonts/anton` and `/archivo`. Install Expo packages with `npx expo install`. No navigation library, no `expo-dev-client`.

## 2. GPS recording

**Decision:** `expo-location/next` first: `ensureBackgroundSessionStarted()` plus `watchPosition()`. It is free, and the source shows it passes fixes straight to our running JavaScript.

| Candidate | Verdict |
|---|---|
| `expo-location/next` background session + watcher | **First.** Documented for this use. Cost: the API is **beta**, so pin the exact version and keep it behind `LocationSource` |
| `startLocationUpdatesAsync` (older API, same package) | Rejected. It holds background fixes in memory and hands them over through JobScheduler. From Android 16 such jobs count against a quota even while a foreground service runs. It can also drop fixes when the queue is stuck |
| Own Kotlin foreground service | Second, if the A56 test fails. Writes to SQLite natively, so it does not depend on JavaScript |
| Transistorsoft | Only with the owner's approval (paid) |

**How it keeps running**
1. On Start, with the app visible: request precise location, then notifications. Wait until `AppState` is `active` (the service cannot start from the background).
2. Start the session (`stopOnTaskRemoved: false`): a foreground service of type `location` with an ongoing notification. This type has no documented time limit.
3. `watchPosition({ profile: FITNESS })`, then **`withInterval(1).restart()`**; the profile alone gives 2 s.
4. Keep the watch handle in a module-level variable. The native side holds only a weak reference.
5. **The fix callback must be synchronous**: no timers, no awaited work. React Native may pause timers when the screen is off.
6. On a watch error: call `restart()` once at once, and again whenever the app returns to the foreground.

**Manifest** (`app.config.ts`)
- Plugin `expo-location` with `isAndroidForegroundServiceEnabled: true`, `isAndroidBackgroundLocationEnabled: false` and a white notification icon. This adds `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION` and `POST_NOTIFICATIONS`.
- **No `ACCESS_BACKGROUND_LOCATION`**: the service is started while the app is visible, so it is not needed.
- `blockedPermissions`: `SYSTEM_ALERT_WINDOW`, `RECEIVE_BOOT_COMPLETED`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `ACCESS_BACKGROUND_LOCATION`. Add `VIBRATE`. Since version 1.2, `INTERNET` and `ACCESS_NETWORK_STATE` are allowed for the map, and `ACCESS_WIFI_STATE` is blocked. Since 1.4.1 also `CAMERA`, `RECORD_AUDIO` and the `READ_MEDIA_` permissions, because `expo-image-picker` is only used for the photo picker of Android.

**Permission outcomes:** precise location denied or approximate only: do not start; explain, with a button to app settings. Notifications denied: recording still starts, with a warning. Location services off: call `enableLocationServices()`.

**Samsung:** test with default battery settings first. The onboarding explains the battery setting and opens the app settings; the app never requests an exemption itself (`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`). After an unexpected interruption it shows a hint with a button to app settings (battery: Unrestricted). Pressing Stop in Android's list of active apps kills the whole app without a callback; section 3 covers that.

### Onboarding

On a new install the app opens with five steps: precise location, notifications, battery usage ([intent-012](../intents/intent-012-onboarding/intent.md)), since version 1.2.0 the choice between runs with and without a map, and an explanation that the runs are only on this phone. The two examples of the map step are drawings in the app, so nothing is asked from OpenStreetMap.

- Every step can be skipped with **Skip**, which closes the onboarding for good. A step that is still wrong offers **Open settings** and **Continue anyway**; one that is right shows **Continue**. The app checks again whenever it returns to the foreground.
- `expo-battery` reads whether Android limits the battery usage. It adds no permission.
- Only a new database gets the setting `onboarding` with value 1; finishing or skipping sets it to 0. The value is written in the same transaction as the schema. An older database never gets it, so an update shows no onboarding. The schema version stays the same.
- An unfinished recording is shown first.

## 3. Persistence and recovery

**Decision:** SQLite (`expo-sqlite`), one synchronous insert per fix. WAL mode with `synchronous=FULL`, so a committed fix also survives power loss. One write per second is cheap.

```sql
runs(id TEXT PRIMARY KEY, type TEXT, status TEXT, started_at INTEGER, ended_at INTEGER, utc_offset_min INTEGER,
     time_zone TEXT, elapsed_ms INTEGER, distance_m REAL, point_count INTEGER)
segments(run_id TEXT, seq INTEGER, started_at INTEGER, ended_at INTEGER, PRIMARY KEY(run_id, seq))
fixes(run_id TEXT, segment INTEGER, t INTEGER, lat REAL, lon REAL, alt REAL, msl_alt REAL, acc REAL,
      PRIMARY KEY(run_id, segment, t))
```

- `status` is `recording`, `paused` or `finished`; at most one run is unfinished. Times are UTC milliseconds. Use `PRAGMA user_version` for migrations and a UUID for `id`.
- Each transition is one transaction and is written **before** the screen changes. Totals in `runs` are written only at stop.
- If an insert fails (for example, storage full): keep the fix in memory, retry it with the next one, and show `record.saveFailed`.

**Recovery.** At launch, if the in-memory controller has no run but the database has an unfinished one:
- `recording`: close the open segment and set `paused`. Its end is the later of the last fix's `t` and `started_at + (last t - first t)`; without fixes it is `started_at`. The second value keeps the time right when the phone clock is ahead of GPS time. Accepted limitation: if the phone clock is behind GPS time, that difference is added to the elapsed time of the interrupted segment, only after a recovery.
- `paused`: leave it as it is.
- The user sees the paused screen with time and distance so far and the notice "Je opname is onderbroken om 14:32. Alles tot dat moment is bewaard." They choose Verder or Stop. The gap is not counted or bridged.
- Do not resume automatically: the app cannot know whether the user is still running.
- No unfinished run: always call `stopBackgroundSession()`, because the library restarts a saved session by itself when the app opens.

## 4. State machine

| From | Event | To | Effect |
|---|---|---|---|
| idle | START | recording | session on, new run, segment 0, watcher on |
| recording | FIX | recording | store, update distance |
| recording | PAUSE | paused | close segment, watcher paused |
| paused | RESUME | recording | open next segment, watcher resumed |
| paused | STOP (hold completed) | idle | save totals, `finished`, watcher and session off |
| launch | RECOVER | paused | section 3 |

Any other combination is ignored without error (double taps, late fixes). STOP is **not** possible from recording.

- **Elapsed time** is the sum of segment durations, calculated from timestamps, never from a counter. It stands still while paused. Negative differences (clock changed) count as 0.
- **Distance** stands still while paused and is never measured across segments.
- **Accepted fix:** valid coordinates and `t` later than the last fix. Everything accepted is stored.
- **Phone clock ahead of GPS time:** the first fix of a segment that lies before the segment start is dropped, because it may be a cached position. A later fix in that segment with a higher `t` is accepted, even if it also lies before the segment start: then the positions are live and the phone clock is ahead. At most one fix per segment is lost, whatever the difference.
- **Counted for distance:** accuracy 30 m or better (or unknown), at least 3 m from the last counted point, implied speed 10 m/s or less. The 3 m step limits drift while standing still. Haversine.
- **Lasting jump** (for example a wrong first fix): per segment, usable fixes that need more than 10 m/s from the last counted point (at least 3 m away) form a row as long as each also fits the previous one in that row (less than 3 m apart, or 10 m/s or less). At the **5th** fix in a row the jump is believed: the jump itself is not counted, only the step from the first to the 5th fix of the row, under the normal rule. The 5th fix becomes the last counted point, or the first of the row if that step does not count.
  - A usable fix that fits the last counted point is checked first; it is handled by the normal rule and clears the row. One that fits neither starts a new row. Inaccurate fixes change nothing. Every segment starts without a row, also in RECOVER; while paused an old row may remain in the state, because no fixes are accepted then.
  - Known limits: with one fix per second, an error of up to about 50 m at the first fix can still be counted, and so can a larger one when the next fix comes so much later that the speed is plausible. Fixes are still all stored and exported.
- **While paused** the service stays on with the notification "Gepauzeerd", so the app is not killed, but GPS is off to save battery.
- **Notification:** title with the distance and time, such as "5.84 km · 32:10", text "Opname loopt" or "Gepauzeerd". Tapping opens the app. No buttons in v1. While recording, a new position updates it at most every 5 seconds; timers may stand still with the screen off. An update only replaces the text of the running service, and pausing or stopping waits for one that is still busy, so that it can never bring the notification back.
- **Hold:** 2,000 ms unbroken. Releasing, sliding off or leaving the app resets it; the run stays paused and a hint appears.
- **No usable points:** the activity is saved with its duration; the download button is disabled with "Geen GPS-punten".

## 5. GPX

- GPX 1.1 (`xmlns="http://www.topografix.com/GPX/1/1"`), UTF-8, `creator="Draf"`. Order: `metadata/time`, and since 1.4.1 the labels and then the gear in `metadata/keywords`, with commas; `trk`: `name`, `type` (`running`), then one `trkseg` per non-empty segment; `trkpt` with `ele`, then `time`.
- Times: UTC ISO 8601 with milliseconds and `Z`. Coordinates: 7 decimals, dot, never exponent notation. Elevation: 1 decimal.
- `ele` uses height above sea level (`msl_alt`) only; otherwise leave it out. The other value (`alt`) is about 45 m off in the Netherlands, and mixing both creates false climbs. Both are stored.
- Export leaves out fixes with accuracy worse than 30 m, because GPX has no accuracy field, so whoever reads the file cannot leave them out. Raw fixes stay in the database.
- Escape `& < > " '`; remove characters XML 1.0 forbids and lone surrogates. No heart rate or device data.
- Name: the name of the run (section 6), and since 1.3.6 its description in `<desc>`; file `draf-2026-12-23-140501.gpx` (local start time). No place names.
- **Share:** write to `cache/share/`, then `Sharing.shareAsync(uri, { mimeType: 'application/gpx+xml', dialogTitle })`. Its source confirms `ACTION_SEND` with a FileProvider content URI and read permission.
- **Clean-up:** at launch and before each share, delete files older than 1 hour. Not right after sharing: the receiving app may still be reading.
- The analysis of the exported file gives the same distance, moving time, elevation and splits as the app (section 5a). Its total time includes pauses, because GPX has no place for them.

### Export (since version 1.1, called backup before 1.0.0)

Decisions are in [intent-007](../intents/intent-007-local-backup/intent.md), [intent-021](../intents/intent-021-version-1/intent.md) and
[ADR 009](../adr/adr-009-optional-backup-password.md). The code and the table names still say backup; the code of the cloud backup says cloud.

- **Zip:** flat names, with AES-256 unless the runner turned the password off (`export_password` in `settings`). `draf-back-up.json` holds `{ format, runs }`; `run-001.json` holds the stored data of the oldest run, and `run-001.gpx` its export if it has points. A change that older versions cannot read needs a higher `format`. The name that a runner chose is an extra field, which older versions skip. Since 1.4.1, `run-001-1.jpg` and so on are the images of that run, in their order. Older versions ignore them.
- **Files:** runs are zipped one at a time in `cache/backup/`, which is emptied afterwards and at launch. The finished zip waits there too, and moves to `cache/share/` when the runner shares it. If sharing fails, it moves back. Closing without sharing, or leaving the page, removes it. Only a confirmed share counts.
- **Password:** 25 characters from an alphabet of 32, so 125 bits, from two `UUID.randomUUID` values without their fixed digits. Stored with `expo-secure-store`.
- **Restore:** added runs are listed in the table `restoring` and stay hidden until the restore is complete. After a failure, or at the next launch, they are deleted.
- **Schema version 2** adds `runs.backed_up`, `restoring` and `settings` (`last_backup_at`; `remind_after` is no longer used since 1.1.0).

### Encrypted cloud backup (since 1.1.0)

Decisions are in [intent-022](../intents/intent-022-version-1-1/intent.md) and [ADR 010](../adr/adr-010-cloud-backup-with-one-password.md).

- **Risks (since 1.3.8):** setting up and restoring first show the risks, with a box that has to be ticked. Not for a backup that is on or locked. Nothing about the tick is stored. See [intent-032](../intents/intent-032-risks-of-the-cloud-backup/intent.md).
- **Code:** the rules are in `src/core/cloud/`, and `src/platform/cloud.ts` has the encryption and the requests.
- **Keys:** the backup password has 125 random bits. HMAC-SHA256 with a fixed label derives from it the id of the backup, the access key, the encryption key and the key for file names. Only the id, the access key and the names reach the server.
- **Files:** each run is one file, encrypted with AES-256-GCM. The name of the file is part of what is checked, so the server cannot swap files. The key and the names differ for every password. A file never changes: after a run gets another name, type, description, labels or gear (`renamed`), is trimmed, or its gear changes, its file is deleted and uploaded again.
- **When:** right after stopping, when the app opens and with **Try now**. Never during a recording. Opening the app makes contact at most once a day.
- **Schema version 5** adds `cloud_backups` and `cloud_files`. The roles of a backup are current, next (a new password, until everything is uploaded) and retired (must still be closed on the server). A deleted run stays in `cloud_files` as `removing` until the server has deleted it.
- **New password:** the old backup stays in use until all runs are in the new one.
- **Turned off elsewhere:** the server answers `closed`, and the app then uploads nothing more. After about a year without contact the server does not know the backup, and the app uploads everything again.

### Deleting an activity

Decisions are in [intent-015](../intents/intent-015-delete-activity/intent.md).

- **Delete:** from the menu of the activity page, after a confirmation. One transaction removes the run, its segments and its fixes. Nothing records that it was deleted, so restoring an export that contains it brings it back.
- **Confirmation:** its text depends on `runs.backed_up`. That says that the run was once in a confirmed export, not that the file still exists.

### Trimming the end (since 1.4.2)

Decisions are in [intent-044](../intents/intent-044-trim-end/intent.md) and [ADR 021](../adr/adr-021-runner-can-trim-the-end.md).

- **Trim:** from the menu of the activity page, after a confirmation. `trimRun` deletes the later fixes and segments, and stores the new end and figures, in one transaction. Nothing is kept, so it cannot be undone. A run without an analysis, or with fewer than two usable points, cannot be trimmed.
- **Place:** `src/core/trimEnd.ts` counts in recorded time, without pauses. A pause is therefore one place on the slider, and an end there is the end of the segment before it.
- **Two clocks:** the end of a segment is by the phone clock and a fix by GPS. The difference is not stored. When fixes lie outside their segment, the clocks differed, and the first fix is taken as the start of the segment. Limit: a phone clock that is behind by less than the time without GPS at the end is not noticed. Points up to that difference before the chosen end are then deleted too; the route on the screen shows it. When a clock that is behind is noticed and the first fix came late, points up to that delay after the chosen end stay.
- **Figures:** while the finger moves, they come from the analysis of the whole run. When it is gone, what stays is analysed again, and exactly those figures are stored.
- **Backups:** the run counts as not in an export (`backed_up = 0`), and its cloud file is replaced as after editing.

### Importing from Strava (beta, since 1.4.2)

The runner chooses the zip of Strava. `src/core/strava/` reads it, and `src/platform/stravaFiles.ts` takes one file at a time out of it.

- **Only Dutch:** Strava translates the columns, types and dates of `activities.csv`. The row in the settings is only there when Draf is in Dutch. Another
  language gives a message.
- **ID:** `strava-` and the number of Strava. A run with that ID is skipped the next time. So is one that shares more than half of the time of the shorter one
  with a run that Draf recorded.
- **Mountain biking:** Strava can leave out that a ride was on a mountain bike. `recognizeMountainbiking` in `activities.ts` also looks at the name, and at the bike:
  when more than half of everything on it is mountain biking, the other ordinary rides on it are too.
- **Another type:** in the preview, the runner can choose another type in Draf for a whole row. The kind of a new bike follows the chosen types.
- **Routes:** own readers for GPX, TCX and FIT, that only take the time, place, height and breaks. `modules/gzip` unpacks `.gz`, with a limit. The height is
  stored as `mslAlt`, and there is no accuracy. All points are kept.
- **Breaks:** a new segment starts after a mark in the file (a track, lap or stopped timer) with more than 3 seconds, or after 2 minutes without points.
- **Cropped in Strava:** the file still has the whole route, so points of more than 10 seconds outside the start and elapsed time of `activities.csv` are left out.
- **Without GPS:** one segment without points. The distance and elapsed time come from `activities.csv`.
- **Storage:** uses the hidden restore of an export (`restoring`), so nothing shows before the last transaction. The analysis happens during the import.
  Cleaning up goes one run at a time (`discardNext`), and then `shrink` gives the room back when that is quick. After a crash with more than 100 runs, that happens after the start instead of before the first screen.
  An import, a restore and a restore from the cloud never run at the same time.
- **Not in an export:** imported runs have `backed_up = 0`.

### An image of a run (since 1.1.0)

- **Layout:** `src/ui/ShareImage.tsx`, an SVG of 1080 × 1350 (1080 × 1920 before 1.2.0). It has only what the runner chose. From the top: the icon of the type with the name in green, the date and time below it, one line with the gear and then the labels (on at most two rows), the description in at most four lines, and the figures. The share menu opens only with the button. `react-native-svg` turns it into a PNG on the phone.
- **Styles (since 1.4.1, [intent-036](../intents/intent-036-share-image-styles/intent.md)):** Map (the default), Poster and Echo, in `src/core/imageStyle.ts`. The app remembers the last one (`image_style`). Race number was there only in 1.4.1 ([intent-043](../intents/intent-043-remove-race-number/intent.md)); who had chosen it gets Map. `src/core/imageLayout.ts` calculates where everything goes, for every style and every choice, without drawing. What is off leaves no gap: the route and the large figure get the space.
- **Photo (since 1.4.1, [intent-041](../intents/intent-041-images/intent.md)):** a fourth style, only for a run with images. It has the layout of Map, with an image of the runner in the place of the map. `src/core/images.ts` calculates the crop, and `src/ui/PhotoCrop.tsx` lets the runner drag it over the preview.
- **Large figure:** Poster shows the first figure that is on very large, and not again between the small ones.
- **Widths:** SVG cannot measure text. `textWidth` (bold Archivo) and `readingWidth` (normal Archivo) add the widths of the letters in the font files, and `displayWidth` (Anton) estimates it. Characters that are not in the lists get a wide estimate.
- **Echo:** eleven rings around the visible part of the route, each drawn as a wide line with a narrower black one over it. They use fewer points (`thinLine`), because every line is drawn 22 times more.
- **Without the map:** the shape of the route, in the style Map on light green. Nothing is asked from OpenStreetMap. Poster and Echo never have a map. The switch is then not there, and its choice comes back with Map.
- **Map:** `src/core/shareImage.ts` chooses the middle and the zoom from the visible part only, so the map does not give away the hidden parts. MapLibre makes a picture of the map alone, and the app draws the route on it.
- **Failure:** MapLibre does not report that a picture failed. The app watches the log for tiles that fail, and stops after 30 seconds. There is no image with an incomplete map.
- **Follows the choices (since 1.3.8):** `ImageScreen.tsx` makes the image when it opens and 0.4 seconds after the last change. Each image belongs to one plan, and only the image of the plan on the screen can be shared. The picture of the map is kept while the view is open, and asked again only if another part is needed.
- **Drawing:** outside the part that scrolls, because Android may not draw what is out of sight. `react-native-svg` does not report a picture that is still in memory, so each drawing reads the map from another address of the same file.
- **File:** in `cache/share/`, under a name that says nothing, for an hour. The map and images that were not shared are deleted when they are replaced or the runner leaves.

### What a shared image contains

Decisions are in [ADR 012](../adr/adr-012-runner-chooses-what-is-shared.md), [ADR 013](../adr/adr-013-type-of-activity-is-always-shared.md), [ADR 014](../adr/adr-014-description-is-shared-by-choice.md), [ADR 018](../adr/adr-018-labels-are-shared-by-choice.md), [ADR 019](../adr/adr-019-gear-is-shared-by-choice.md) and [intent-033](../intents/intent-033-version-1-4-0/intent.md). Sharing with a link existed from 1.1.0 to 1.3.8 and is gone ([ADR 017](../adr/adr-017-cloud-api-without-shared-runs.md)).

- **Screen (since 1.4.0):** the share button has the image icon with a small share icon in front, and opens the image view directly.
- **Code:** the rules are in `src/core/sharing/`. The runner chooses each part (`choices.ts`), except the type, which is always there. The app remembers the choices, except the map, which follows the setting, and hiding start and finish, which is on every time.
- **Trimming:** cuts by distance along the route, at an interpolated place. The random extra is chosen once per run (`trim_extras`), so that sharing again does not reveal more.
- **Schema version 4** added `shares` and `trim_extras`. Schema version 10 removes `shares`, the table of links.
- **Limit:** deleting an activity also deletes its random extra. If it comes back from an export and is shared again, its cut can differ by up to 100 metres.

## 5a. Analysis, charts and map (since version 1.2)

Decisions are in [intent-009](../intents/intent-009-typescript-analysis/intent.md).

- **Shared analysis:** `src/core/analysis/` is also used by the test dashboard. It uses no packages, and works on the same rounded points as the GPX export (`src/core/runAnalysis.ts`).
- **Distance:** the live distance of section 4 is shown while recording. After stopping, the analysed distance replaces it in `runs.distance_m`. The analysis never changes the recorded fixes; only the runner can delete the end of them (see Trimming the end). If the analysis fails, the live distance stays.
- **When:** the start screen analyses runs one at a time while it is shown, never during a recording. A run is marked first, so that a run on which the app crashes is not tried again at every start (see the three attempts under Time and pace). Opening an activity also analyses it.
- **Schema version 3** adds `runs.analyzed`. A restored run is analysed again. The setting `always_show_map` is not in an export.
- **Activity page:** opens from the list, only in the idle mode. Since 1.4.1 its details are in tiles (`Tile.tsx`): the date, start time and description below the name, and the gear and labels below the map, or below the figures without one. Time leaves out pauses, as in the list; pace is that time divided by the distance.
- **Route and charts:** drawn with `react-native-svg`. Pauses and gaps are never bridged.
- **Map:** MapLibre with the image tiles of OpenStreetMap. The module is loaded only when a map is shown. **Show map** in the settings is off at first. With it off, the page of an activity has **Show once**, for this visit, and a link to the settings. Without a map, the route is a dark line on light green. The preview when sharing shows the parts that are not shared dashed. Requests carry `Draf/<version>` as the user agent, as OpenStreetMap requires. The plain line covers the map until it is complete, and stays if a tile fails or nothing happens for 10 seconds.
- **Log:** when a tile fails, MapLibre writes its number to Android's log on the phone, and so roughly the place. The app needs that message to notice the failure and cannot keep it out of that log. Other apps cannot read it; a bug report from the phone can contain it.

### Map while recording

Decisions are in [intent-026](../intents/intent-026-version-1-3-5/intent.md), since version 1.3.5.

- **Data:** `live` in the state of the recorder (`src/core/live.ts`) has the current pace, position, direction and the line on the map. It follows from the fixes and is never stored. The line is in parts of 100 points, so that only the last part is sent to the map again.
- **Current pace:** over the last 15 seconds, and only from 5 seconds on. Null below the slowest speed of the type. The screen also shows a dash when paused and when the GPS status is not ok.
- **Average pace:** the time so far divided by the live distance. After stopping, the analysed distance replaces the live one, so the average can differ slightly.
- **Map:** `src/ui/LiveMap.tsx` is loaded only while the map is on and there is a position, also before Start. The camera jumps once per second without an animation, to save battery, and only while the app is visible. A touch stops that until **Follow me**. The map follows `always_show_map`. **Show once** counts only for that recording, also when chosen before Start, and is not stored (`src/ui/mapSetting.ts`). The settings can be opened before Start, but not during a recording.
- **Failure:** a message shows for 30 seconds after a tile that fails, and when the map is not complete for 10 seconds while the app is visible. The line and arrow stay.
- **Screen:** `src/platform/screen.ts` keeps the screen on with `expo-keep-awake`, only while recording with the map on.

## 6. Screens and copy

Versions 1.1 and 1.2 in this document are from before the numbering started again at 0.1. The interface is in Dutch on a Dutch phone and in English on every other phone, until the runner chooses a language in the settings (`language` in `settings`; `src/platform/language.ts`). The Dutch texts below are in `nl.json`; `en.json` has the same keys. The list shows the name, distance, moving time and moving pace, with a dash for what is not known yet, and below them the date and time. It does not show labels ([intent-040](../intents/intent-040-calmer-activity-card/intent.md)); the download button moved to the page of the activity. The settings, behind the gear on the start screen, have the language, the labels, the gear, the cloud backup, the export page and the version and build number, with the number of the pull request in a test build.

**Types (since 1.3.0):** every run has a type: `road`, `trail`, `walking`, `cycling` or `mountainbiking`, and since 1.3.5 also `bootcamp` or `swimming`, and since 1.4.1 `other` (`src/core/activityType.ts`). The runner chooses it before Start, and can change it on the activity page. The type decides the maximum speed (36 km/h on foot, 100 km/h on wheels and for `other`, 10 km/h in the water) of the live distance and of the analysis, the slowest speed that counts as moving in the analysis (1.8 km/h, in the water 0.9 km/h), the length of a split (1 km, in the water 500 m), and whether the app shows pace per kilometre, pace per 100 m or speed; the stored figures are always distance and time. Changing it analyses the run again and stores the type and figures at once; the fixes never change. Schema version 8 adds `runs.type`; older runs are `road`. Exports, cloud files and GPX files have the type, an unknown one is read as `road`, and a changed type replaces the cloud file. The last used type is `last_type` in `settings`. See [intent-025](../intents/intent-025-version-1-3/intent.md), [intent-038](../intents/intent-038-other-activity-type/intent.md) and, for sharing, [ADR 013](../adr/adr-013-type-of-activity-is-always-shared.md).

**Names:** every run has a name, such as "Sunset Run", chosen from a fixed list for the part of the day in which it started (`src/core/runName.ts`). It follows from the start time and the id of the run, so it is always the same and is not stored. Only a name that the runner chose is stored (`runs.name`, schema version 6). The names are English in both languages, and end on Run, Bootcamp, Walk, Ride, Swim or Activity.

**Descriptions (since 1.3.6):** a run can have a description of at most 500 characters, with line breaks (`runs.description`, schema version 9). One view changes the type, name and description, and `editRun` stores them in one transaction. Exports, cloud files and GPX files have the description; one that is wrong or too long never costs the run. See [intent-027](../intents/intent-027-version-1-3-6/intent.md).

**Edit view (since 1.4.2):** editing an activity fills the screen (`src/ui/EditActivity.tsx`). Cancel and Save, and the message that saving failed, stay in a footer below the fields and above the keyboard. It is a `Modal`, so the page of the activity behind it stays as it was. See [intent-046](../intents/intent-046-edit-view/intent.md).

**Labels (since 1.4.1):** a run can have at most three labels (`src/core/labels.ts`). The edit view chooses and makes them, and `editRun` stores them with the rest. Only the settings hide and delete them. A hidden label is not offered, but stays on the runs that have it. Schema version 11 adds `labels(key, label, hidden)`, what the runner can choose from, and `run_labels(run_id, key, label)`. The key is the label without capitals, so that a label exists once. The standard labels are stored and exported as `draf:race` and `draf:recovery`, and shown in the language of the app; all others are stored as typed. Exports and cloud files have the labels of each run; wrong ones never cost the run. Restoring adds them to `labels` when it is complete. See [intent-034](../intents/intent-034-version-1-4-1/intent.md).

**Gear (since 1.4.1):** the runner has a list of gear, empty at first, and a run has one piece or none (`src/core/gear.ts`). A piece has a kind, a name or none, a starting distance in whole kilometres, and can be hidden. Before Start, `lastGear` suggests what the newest run of that type has; the edit view changes it. The totals are the starting distance and the distance of all finished runs. Schema version 12 adds `gear`, `runs.gear_id` and `restoring_gear`, where the gear of a restore waits until it is complete. Exports and cloud files have the gear inside each run, with all its values, so gear without runs is not in them. When files differ, the one with the last `changedAt` counts; gear that is on the phone stays as it is. Changing, hiding or deleting gear replaces the cloud files of its runs. Wrong gear in a file never costs the run. See [intent-035](../intents/intent-035-gear/intent.md) and [ADR 019](../adr/adr-019-gear-is-shared-by-choice.md).

**Images (since 1.4.1, [ADR 020](../adr/adr-020-images-stay-off-the-server.md)):** a run has at most five. `src/platform/images.ts` opens the photo picker, makes a JPEG copy of at most 1600 pixels and keeps it in `files/images/` under a random name. The tables `run_images` and `restoring_images` have only those names. They are not part of `RunSummary` or `RunData`, so that they cannot end up in the cloud backup. The database changes first and the files after that; at each start, files without a row are deleted. On the page of a run, they are beside the map in a list that swipes: one finger then no longer moves the map.

**Time and pace:** moving time and moving pace are the figures of a run in the list, in Statistics and at first when sharing. Total time and average pace are only on the page of the activity and in a share option. The clock during a recording is the total time so far. Schema version 7 adds `runs.moving_s` (null: not known) and has every run analysed again in the background to fill it. An analysis that is cut off, because Android closes the app, is tried up to three times. Exports and the cloud backup do not contain it. Without altitude data, the page of the activity and the share screen show nothing about elevation.

**Pages** start with their title. There is no Back button: Android's own back does that.

**Statistics**, behind the chart on the start screen, is a menu since 1.4.1, with three lists: the types, the gear and the labels that have activities, each with its kilometres of all time. A tap opens the page of one of them (`StatisticsDetail.tsx`), which is the same for all three: a total, a chart, and the months or calendar weeks with their activities. The choice between week and month is a small switch in the card of the chart, with week as the default since 1.4.2 ([intent-045](../intents/intent-045-week-before-month/intent.md)). It is kept as `statistics_unit` in `settings`; it is not in a backup. The filters on period and type start at "All" each time. A run counts for the month or week in which it started, by the clock where the run was, and weeks are those of ISO 8601 (`src/core/statistics.ts`). The time is the moving time, as in the list. The pace is that time divided by the distance, without runs that have no distance. A run without a known moving time only counts for the distance. A page has one unit; when its types differ, that is km/h. See [intent-037](../intents/intent-037-label-statistics/intent.md).

One screen, dark theme only. Copy the values of `src/web/src/tokens.css` into `src/app/src/ui/tokens.ts`. Anton for display text (uppercase, `skewX -8deg`), Archivo for the rest, square corners, DRAF wordmark in lime.

| Mode | Content |
|---|---|
| Idle | Bar with the wordmark, **Go**, the chart and the gear, list of activities, newest first |
| Ready (after Go) | Type, GPS status, the map or a text that it is off, the types and **Start**. Android's back returns. GPS only searches while this is visible. Nothing is stored and there is no notification |
| Recording | Type and GPS status, the map or a text that it is off, and distance, time, current and average pace or speed in the same size and in white, **Pauze** |
| Paused | As above with "Gepauzeerd", **Verder**, and **Stop** where Pauze was |

Keys in `src/app/src/locales/nl.json`:

| Key | Text | Key | Text |
|---|---|---|---|
| `record.start` | Go | `gps.searching` | Zoeken naar GPS… |
| `record.pause` | Pauze | `gps.ok` | GPS goed |
| `record.resume` | Verder | `gps.weak` | GPS zwak |
| `record.stop` | Stop | `permission.location` | Draf heeft je precieze locatie nodig om je activiteit op te nemen. |
| `record.stopHint` | Houd 2 seconden vast om te stoppen | `permission.notifications` | Zonder meldingen zie je niet dat de opname loopt. |
| `record.paused` | Gepauzeerd | `permission.settings` | Instellingen openen |
| `record.time` / `.distance` | Tijd / Afstand | `list.title` | Activiteiten |
| `record.interrupted` | Je opname is onderbroken om {{time}}. Alles tot dat moment is bewaard. | `list.empty` | Nog geen activiteiten. |
| `record.batteryHint` | Zet het batterijgebruik van Draf op Onbeperkt om dit te voorkomen. | `activity.download` | GPX downloaden |
| `record.saveFailed` | Opslaan lukt niet. Controleer je opslagruimte. | `list.openLabel` | {{name}}, {{distance}}, beweegtijd {{duration}}, beweegtempo {{pace}} per kilometer, {{day}} {{time}} |
| `record.startFailed` | Opnemen lukt niet. Probeer het opnieuw. | `activity.noPoints` | Geen GPS-punten |
| `stopDialog.title` | Activiteit stoppen? | `activity.shareFailed` | Delen lukt niet. Probeer het opnieuw. |
| `stopDialog.confirm` / `.cancel` | Stoppen / Annuleren | `notification.recording` / `.paused` | Opname loopt / Gepauzeerd |

The keys `backup.*`, `password.*`, `save.*` and `restore.*` belong to the Export page; their text is approved with the [mockups](../intents/intent-021-version-1/designs/app.html). The screen opens from the idle mode only.

Also used: `app.name` (Draf), and `record.km` ({{value}} km). If the user refuses to turn on location services, `record.startFailed` is shown.

**Which error:** a Start or Verder that rejects with `storage_unavailable` shows only `record.saveFailed`; any other rejection shows `record.startFailed`. Both appear only when there are two separate problems: earlier fixes are still unsaved and GPS refuses as well.

GPS status: searching = no accepted fix received for 10 s, measured on the phone clock at receipt (`lastFixAt`), never against the fix's own `t`; weak = last accuracy worse than 30 m; otherwise ok.

**Hold feedback:** Stop takes exactly the place Pauze had, so the hint stands above it. The button fills from left to right in 2 s and the hint is always visible. Short vibration on press, longer on completion (React Native `Vibration`). With reduced motion on, show 2-1 instead of the fill.
**Accessible alternative:** the Stop button's `activate` accessibility action (TalkBack, switch access) opens `stopDialog`. An ordinary short tap does not. Main buttons at least 72 dp high, others 48 dp; labels and states set; no per-second announcements.

## 7. Modules

`src/core` and `src/data` must not import React Native or Expo. Only `src/platform` touches native modules.

```ts
// src/core/types.ts
export type Fix = { t: number; lat: number; lon: number; alt: number | null; mslAlt: number | null; acc: number | null };
export type RunStatus = 'recording' | 'paused' | 'finished';
export type Segment = { seq: number; startedAt: number; endedAt: number | null };
export type RunSummary = { id: string; type: ActivityType; status: RunStatus; startedAt: number; endedAt: number | null;
  utcOffsetMin: number; timeZone: string; elapsedMs: number; distanceM: number; movingS: number | null; pointCount: number }; // pointCount = exportable points
export type NewRun = Pick<RunSummary, 'id' | 'type' | 'startedAt' | 'utcOffsetMin' | 'timeZone'>;
export type RunData = { run: RunSummary; segments: Array<Segment & { fixes: Fix[] }> };

// src/core/recorder.ts  (pure state machine)
export type RecorderState = { phase: 'idle' } | { phase: 'recording' | 'paused'; run: NewRun; segments: Segment[];
  distanceM: number; anchor: Fix | null; lastFix: Fix | null; pointCount: number; interruptedAt: number | null;
  live: Live;                                                          // src/core/live.ts: for the screen only, never stored
  droppedT?: number | undefined;                                       // t of the one early fix dropped in this segment
  jump?: { first: Fix; last: Fix; count: number } | undefined };       // row of fixes that may be a lasting jump
export type RecorderEvent = { type: 'START'; run: NewRun } | { type: 'FIX'; fix: Fix } | { type: 'RECOVER'; data: RunData }
  | { type: 'PAUSE' | 'RESUME' | 'STOP'; at: number };
export function reduce(s: RecorderState, e: RecorderEvent): RecorderState; // same reference = ignored; a dropped early fix only changes droppedT
export function elapsedMs(s: RecorderState, now: number): number;

// src/core/distance.ts, gpx.ts, hold.ts
export function isUsable(fix: Fix): boolean; // accuracy rule, shared by distance and export
export function writeGpx(data: RunData, name: string): string;
export function gpxFileName(startedAt: number, utcOffsetMin: number): string;
export const HOLD_MS = 2000;
export function holdProgress(pressedAt: number | null, now: number): number; // 0..1

// src/core/ports.ts
export interface RunStore { // synchronous; throws on failure
  createRun(run: NewRun): void;                                 // also opens segment 0
  appendFix(runId: string, segment: number, fix: Fix): void;    // same t again: ignored
  pause(runId: string, at: number): void;
  resume(runId: string, segment: number, at: number): void;
  finish(runId: string, at: number, totals: { elapsedMs: number; distanceM: number; pointCount: number }): void;
  loadUnfinished(): RunData | null; listFinished(): RunSummary[]; loadRun(id: string): RunData | null;
}
export type Totals = { distanceM: number; elapsedMs: number }; // in the notification
export interface LocationSource {
  search(onFix: (f: Fix) => void, onError: (code: string) => void): Promise<void>; // before Start: only the watcher
  start(onFix: (f: Fix) => void, onError: (code: string) => void, totals: Totals): Promise<void>; // session, then watcher
  pause(totals: Totals): Promise<void>; resume(totals: Totals): Promise<void>;
  show(totals: Totals): void;                                                     // only while recording
  stop(): Promise<void>;                                                          // safe to repeat
  reviveIfNeeded(): void;                                                         // on return to foreground
}
// src/core/controller.ts  (one module-level instance; survives screen re-creation)
export const STORAGE_UNAVAILABLE = 'storage_unavailable'; // Error.message; view().saveFailed is then true
export type ControllerView = { state: RecorderState; saveFailed: boolean; gpsError: boolean;
  lastFixAt: number | null }; // now() when the last accepted fix came in; null after start and resume. Also has `found`: the last fix before Start
export function createController(d: { store: RunStore; source: LocationSource; now(): number; newRun(type: ActivityType): NewRun }): {
  search(): Promise<void>; stopSearch(): Promise<void>; // before Start; neither rejects
  recover(): Promise<void>; start(type: ActivityType): Promise<void>; pause(): Promise<void>; resume(): Promise<void>; stop(): Promise<void>;
  view(): ControllerView; subscribe(l: () => void): () => void };

// src/data/sqlRunStore.ts  (driver matches expo-sqlite; tests use node:sqlite)
export interface SqlDriver { execSync(sql: string): void; runSync(sql: string, params: (string | number | null)[]): void;
  getAllSync<T>(sql: string, params: (string | number | null)[]): T[]; withTransactionSync(fn: () => void): void }
export function createSqlRunStore(db: SqlDriver): RunStore; // creates or migrates the schema
```

Start order: `source.start`, then `createRun`; fixes that arrive in between are dropped. If `createRun` fails, call `source.stop`. Pause and stop write to the store first, then touch the source.

Resume order: source first, then the store, so GPS is known to work before the segment opens. If either fails, the run stays paused and the source goes back to paused: GPS off, notification "Gepauzeerd". This also holds for the first resume after a recovery, which uses `source.start`.

Rejections: `start` and `resume` reject when they do not lead to recording because GPS or storage fails. If `resume` fails on storage, or `start` because the unfinished run cannot be read, the error message is `STORAGE_UNAVAILABLE`. `pause`, `stop` and `recover` never reject; a failed write shows as `saveFailed`. An ignored action resolves.

Stop is refused while fixes or totals cannot be saved: the run stays paused with `record.saveFailed`, and every new Stop or Verder tries again.

## 8. Privacy

- Location stays on the phone. Nothing leaves the phone until the runner chooses it: an image or file that the runner shares, an export (encrypted unless the runner turns that off), the encrypted cloud backup, or the map. For the map, the app asks OpenStreetMap for the images around the route, so OpenStreetMap sees the IP address and the area. It never sends the route itself. Map images that were viewed are kept in the app's private storage.
- `android.allowBackup: false`. On some phones that does not stop phone-to-phone transfer, so `src/app/plugins/withNoBackup.ts` also sets `dataExtractionRules` excluding every domain for cloud backup and device transfer.
- The export password and the password of the cloud backup are in Android's protected storage and never in a log. When copied, it is marked as sensitive for the clipboard.
- Only the fields for these two passwords, with their names, are open to Android Autofill, so that a password manager can save and fill them in. `modules/autofill` tells Android that a form is done
  once the password is right and in use, or that it was cancelled when the runner leaves. See [intent-038](../intents/intent-038-password-manager/intent.md).
- `expo-secure-store` brings in two fingerprint permissions. They are blocked in `app.config.ts`, because Draf does not use them.
- Logs carry codes and counts only: no coordinates, file contents, file names or fix objects. The exception is a map tile that fails (section 5a). No crash reporting service.
- The database is private to the app but not separately encrypted. Accepted for a personal phone.

## 9. Acceptance criteria

**Provable here**
1. `npm run typecheck` and `npm test` pass in `src/app/`, also with an empty Jest cache; `src/core` and `src/data` within the app have no React Native or Expo imports.
2. Every transition in section 4, and every ignored combination, is tested; elapsed time and distance stand still while paused. Live and recovered distance are equal after every fix, also in the middle of a lasting jump.
3. With `node:sqlite` on a file: kill the process (`SIGKILL`) during recording; every fix whose insert returned is present and recovery gives `paused`.
4. A failed insert loses no fix once storage works again.
5. The generated GPX (two segments, special characters, negative and very small coordinates) parses in the shared analysis with the same segments and points, times to the millisecond and 0 invalid points.
6. Hold: 2,999 ms does not stop, 3,000 ms does; release, slide-off and backgrounding reset it; `activate` opens the dialog, a short tap does not.
7. Sharing passes the right MIME type and a `cache/share/` file; clean-up follows the 1 hour rule (mocked).
8. No hard-coded interface text; app tokens equal the web's dark tokens.
9. The container builds the APK. Its manifest has the service type `location`, exactly the intended permissions (no background location) and backup off; the signature matches the stable key and is not the debug key.

**Needs the A56** (install the APK by copying it to the phone; no adb from the container)

10. Install, permission prompts, Start, Pause, Verder and the 2 s Stop work; the style looks right.
11. Share sheet opens; the file arrives in at least one app and opens in the GPX test screen.
12. First a 30-minute run with the screen off, then spike scenarios A to F of the system design, except syncing. Pass: never killed, at least 98% of 1 Hz fixes, no gap over 10 s in open sky, distance within 2% of the reference, 10% battery per hour or less.
13. Swipe the app away while recording: it continues and reopening shows the live run. Press Stop under active apps: reopening shows the recovery notice and loses no stored fix.
14. TalkBack can stop an activity. Install a newer APK over the old one: activities remain.

**The app is not proven reliable for a real run until 12 and 13 pass.**

## 10. Exclusions, risks, actions

**Not in v1:** upload, sync, login, heart rate, auto-pause, renaming activities, deleting activities (added later, see section 5), light theme, notification buttons, iOS, Play Store.

| Risk | Handling |
|---|---|
| JavaScript or CPU sleeps with the screen off, or stops after the app is swiped away | Criteria 12 and 13; the fallback is the Kotlin service behind the same `LocationSource` |
| Android delivers several fixes at once; the library keeps only the last | We request no batching; the 98% criterion shows it |
| Beta API changes | Exact version pin, one adapter file |
| Uninstalling or a lost signing key deletes all activities | The encrypted cloud backup, or an export outside the phone; back up the key |

**Unverified:** screen-off and swipe behaviour on any device; React Native timers pausing; whether `msl_alt` is filled on the A56 (if not, files have no elevation); `skewX` on Android; which apps accept `application/gpx+xml`; the A56's Android version. The Samsung guidance found does not cover One UI 7 or later.

| Owner | Work | Files |
|---|---|---|
| Frontend-Developer | Types and ports first, then core, store, platform adapters, UI, config plugins, test tool setup | `src/app/**` except `src/app/tests/**` |
| Tester | Tests from sections 4, 5, 7 and 9: Vitest for core and data, `jest-expo` for UI; golden GPX; A56 checklist | `src/app/tests/**`, `tests/fixtures/synthetic/app-*.gpx`, `.docs/testing/android-a56-checklist.md` |
| Cloud-Architect | Container, signing, manifest and signature checks (criterion 9) | `docker/android-build/`, `scripts/build-android.ps1` |

Frontend-Developer sets `npm test` to run `vitest run` on `tests/core` and `tests/data`, and `jest` on `tests/ui`. The golden GPX is generated by a Tester script from fixed input; Vitest compares `writeGpx` with it, and the tests of the GPX test page parse it. The Tester reports bugs instead of editing `src/app/src`. Signature changes go through the Lead.
