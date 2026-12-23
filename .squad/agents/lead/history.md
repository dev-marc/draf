# Lead — History

## Core Context

- **Role:** Lead / Architect
- **Joined:** 2026-12-23

## Learnings

<!-- Append new learnings below -->

- 2026-12-23: Design Review for the Android app v1; contract in docs/design/android-app-v1.md. In expo-location 58, the older startLocationUpdatesAsync delivers fixes through JobScheduler, while the beta expo-location/next watcher delivers in-process under a foreground service (read in source, not tested on a device). FITNESS profile defaults to 2 s; use withInterval(1).restart().

- 2026-12-23: Reviewed mobile/** : REJECT. Never compare GPS fix times with the phone clock: a clock 1 h ahead lost every fix. Contract sections 3, 4, 6, 7 changed accordingly.

- 2026-12-23: Re-review of mobile/**: REJECT; the four earlier changes are cleared. New rules in the contract: lasting jump (5 fixes in a row) and one error message per cause. Run Jest with --no-cache in reviews: a warm cache hid a 5 s timeout on the first UI test. Mutating platform adapters showed untested GPS restart and session options.
