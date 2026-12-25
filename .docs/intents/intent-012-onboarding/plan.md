# Plan: Onboarding for the phone settings

- **Intent:** [intent-012](intent.md)
- **Date:** 2026-12-25
- **Check:** reviewer and tester. It is a new feature that touches the permissions for GPS
  recording and the stored settings.

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/data/sqlRunStore.ts`, `core/ports.ts` | Marks a new database and stores that the onboarding is over |
| `src/app/src/platform/permissions.ts` | Reads each setting without asking, and asks for location or notifications |
| `src/app/src/ui/Onboarding.tsx`, `App.tsx` | The three steps, before the activity list |
| `src/app/src/locales/` | Texts in English and Dutch |
| `src/app/package.json` | `expo-battery` |
| [App design](../../designs/android-app-v1.md) | New section and the changed battery rule |

## Choices

- Only a new database gets a marker. Without one the onboarding stays away, so an update never
  shows it. This needs no new schema version, so test APKs of other branches still open the data.
- The marker and all schema steps are one transaction, so a first launch that is cut off starts
  over as a new install.
- If storing the choice fails, the onboarding closes anyway and returns at the next launch.
- If a setting cannot be read, it counts as not right, and the runner can still continue.

## How to verify

- In `src/app`: `npm run typecheck`, `npm run test:unit`, `npm run test:ui -- --no-cache`
- Compare the built screens with the [mockups](designs/onboarding.html).
- The APK build of the pull request checks that there are no new permissions.
- On a phone: the steps in the pull request.

## Risks

- Android's names for the settings differ per phone, so the directions may not match exactly.
- The real battery check and Android's questions only run on a phone.
