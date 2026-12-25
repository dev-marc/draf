# Intent: Onboarding for the phone settings

- **ID:** intent-012
- **Status:** approved
- **Date:** 2026-12-25
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-25
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md)

## Problem

Draf needs the right phone settings to record a whole run. It only asks for location and
notifications at the first Start, when the runner wants to leave. It never asks about battery
usage: a hint appears only after Android has interrupted a run.

## Desired outcome

A new runner sets precise location, notifications and battery usage before the first run, and
sees whether each one is right. Anyone in a hurry, such as a tester, skips everything with one
press.

## Affected users and systems

- Runners and testers who install Draf for the first time or clear its data.
- The Android app: its first screen, stored settings and texts, and one new package.

## Decisions

### When it appears

- Only on a new install, or after the app's data is cleared. Whoever updates from an earlier
  version never sees it, even without any activities.
- It ends after the last step or with **Skip**, and then never returns. The runner lands on the
  activity list, and recording does not start by itself.
- If the app closes halfway, the onboarding starts again at step one.
- Android can destroy and rebuild the screen while the runner is in the settings. That counts as
  closing halfway.
- The app cannot reopen it. The checks at Start and the existing notices stay as they are.

### Steps

1. **Precise location**, with Android's own question.
2. **Notifications**, with Android's own question.
3. **Battery usage**: a button opens Draf's page in the Android settings, where the runner
   chooses Battery and then Unrestricted.

- All three steps are always shown, one per screen, each with a short reason.
- **Skip** is on every screen, closes the whole onboarding, and is there in every version of the
  app. There is no separate test version.
- If a setting is still wrong after the runner tried, the step stays open and says what is
  missing, with **Open settings** and **Continue anyway**. The latter goes to the next step only.
- Draf checks again when the runner returns to the app. A setting that is right shows as done,
  with **Continue**. That is also how a step looks if the setting was right from the start.

### Data and privacy

- Only the fact that the onboarding is over is stored, on the phone. It is not part of a backup.
- Nothing is sent anywhere.

### Dependencies and costs

- `expo-battery` is added, to read whether Android limits Draf's battery usage. There are no costs.
- The app gets no new Android permissions. In particular, it does not use
  `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`, which Google Play restricts.
- The rule in the [app design](../../designs/android-app-v1.md) that the app does not ask for a
  battery exemption changes: the onboarding now explains the setting and opens the settings.

## Mockups

[Onboarding screens](designs/onboarding.html)

## Exclusions

- A settings page, or another way to reopen the onboarding.
- Asking existing users about battery usage.
- Android's direct pop-up for the battery exemption.
- Switching on the phone's location. Draf still handles that at Start.
- Settings of phone makers beyond Android's own battery usage.

## Acceptance criteria

1. A new install opens with step 1; an update from an earlier version opens with the activity
   list, with or without activities.
2. Skip on each of the three steps leads to the activity list, and the onboarding stays away
   after a restart. The same holds after completing the last step.
3. Precise location shows as done. Approximate or refused location shows what is missing.
4. Refused notifications and limited battery usage show what is missing; allowed notifications
   and Unrestricted show as done.
5. After a change in the Android settings, the step is up to date when the runner returns.
6. Continue anyway goes to the next step, and from the last step to the activity list.
7. After skipping, Start still asks for the permissions and refuses without precise location.
8. An interrupted recording is always shown first, never hidden behind the onboarding.
9. All texts exist in English and Dutch, and a screen reader can use every step.
10. The built app has no new Android permissions.

The battery check and the settings screen need a check on a real phone, with steps in the pull
request.

## Open questions

None.
