# Backend-Developer — History

## Core Context

- **Role:** Back-end Developer (C#)
- **Joined:** 2026-12-23

## Learnings

<!-- Append new learnings below -->

### 2026-12-23: GPX test screen backend (step 0a)
- `src/Draf.Processing` (pure), `src/Draf.Api` (Functions isolated, `POST /api/v1/analyze`, DRAF_LOCAL=true only), tests in `tests/`, fixtures in `tests/fixtures/synthetic/`.
- 16 tests passed. Container never built or run: Docker daemon was off and Core Tools are not installed.
- No Python on this host; use node for scripts.

### 2026-12-23: Android app v1 revision after Lead's rejection
- Fixed four points in `mobile/src`: clock-ahead fixes and recovery end (recorder.ts + sqlRunStore.ts must stay equal), `lastFixAt`, failed resume goes back to paused and rejects (also when storage fails), Stop in the place of Pauze.
- expo-location watcher: `restart()` never resumes a paused watcher, but a refused watcher is not paused, so it must be paused explicitly.
- Headless Edge `--dump-dom` hangs on this host; serve the page on 127.0.0.1 and use the Browser pane instead.

### 2026-12-23: Android build container revision after Security-Specialist's rejection
- Key creation needs `-CreateSigningKey`; the fingerprint lives in `docker/android-build/signing-certificate.sha256` (committed by the owner after the first build). Manifest checks are in `check-manifest.mjs`.
- PowerShell 5.1: `Get-Content -Raw` on an empty file gives null, even with a `[string]` cast; use `[IO.File]::ReadAllText`.
- `sdkmanager` is now a wrapper around Google's Android CLI and does read `/root/.androidrc`.
