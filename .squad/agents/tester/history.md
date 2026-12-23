# Tester — History

## Core Context

- **Role:** Test Engineer
- **Joined:** 2026-12-23

## Learnings

<!-- Append new learnings below -->

- 2026-12-23: Android app tests live in mobile/tests (Vitest for core and data, jest-expo for the full app on mocked native packages in support/native.ts). Importing React Native Testing Library restarts jest's fake clock and drops spies on Date: set the time and time zone after that import. Advance time in steps of 1 s, because one large act() collapses the per-second ticks.
- 2026-12-23: My first tests copied two wrong contract rules (phone clock ahead of GPS time, GPS status) and so passed on a broken app. Also test whether a contract rule holds under real conditions, such as clock differences.
