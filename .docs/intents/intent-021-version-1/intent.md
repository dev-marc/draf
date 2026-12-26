# Intent: Version 1.0, in English and Dutch

- **ID:** intent-021
- **Status:** approved
- **Date:** 2026-12-26
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-26
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md),
  [ADR 004](../../adr/adr-004-github-pages-project-site.md),
  [ADR 005](../../adr/adr-005-build-and-sign-in-github-actions.md),
  [ADR 008](../../adr/adr-008-shared-runs-on-azure.md),
  [ADR 009](../../adr/adr-009-optional-backup-password.md) (exports with an optional password)

## Problem

Draf is ready for version 1.0, but:

- it has a complete Dutch translation that nobody can choose, and the website is only in English;
- there is no place for settings, so Backup has its own button on the start screen;
- a backup always needs a password, and the app does not say clearly why a runner needs a backup;
- after creating a link for a run, the runner has to find it at the bottom of a page;
- the website says little about local backups and private sharing, does not show what is planned, and
  does not invite anyone to test;
- the README repeats the website instead of explaining the technical side, and the name of `src/web`
  is easily confused with the website in `src/site`.

## Desired outcome

Draf 1.0.0 works in English and Dutch, in the app, on the website and on the pages of shared runs. Runners
understand why they need an export of their runs and choose whether it has a password. A new link can be sent at once. The
website shows what Draf does, what may come next and how to help test it. The README is about the
technical side only.

## Affected users and systems

- Runners, people who receive a shared run, visitors of the website, and testers.
- The app, the website, the pages of `share.draf.run`, the release scripts and the documentation.
- The API, encryption, GPS recording and stored runs do not change. Draf also stores the
  language and whether exports get a password.

## Decisions

### Version

- Everything ships in one pull request. Merging it releases `1.0.0`. Each later release adds one to the
  last number: `1.0.1`, `1.0.2` and so on. The owner starts `1.1` or `2.0` by changing one line in
  `scripts/version.mjs`.
- The Android build number keeps counting, so `1.0.0` installs over `0.7` and runs stay. As now, only the
  five newest releases remain available, counting old and new numbers together.

### App

- A gear icon in the upper right corner of the start screen replaces the Backup button. Screen readers
  announce it as "Settings".
- The Start button moves from its own row to the top bar, directly after the logo. It is as tall as the logo
  and only as wide as its text. The gear has the same height, at the far right. The area that reacts to a touch is
  at least 48 high for both. The button is called **Go** in every language, with a running figure. The figure is gender-neutral and drawn by Draf, because older Android
  versions show the emoji of a runner facing right as two loose symbols.
- Stopping a run takes 2 seconds of holding the button instead of 3.
- The settings page has the language, an Export row with the date of the last export, and the version
  number. The version number moves there from below the list.
- The Export row opens the export page. Back returns to the settings, and from there to the
  start screen. The reminder on the start screen still opens that page directly; Back then
  returns to the start screen.
- Settings cannot be opened during a recording.
- The app follows the language of the phone: Dutch on a Dutch phone, English on every other phone. Once
  the runner chooses English or Nederlands, that choice is kept on the phone and wins. It works at once
  and also sets how dates and numbers look. Existing runners with a Dutch phone therefore see Dutch after
  the update.

### Notification during a run

- The notification shows the distance and the time, such as "5.84 km · 32:10", with "Recording" or "Paused" below
  it. The figures and the format are the same as in the app, in the chosen language.
- They change at most every 5 seconds while recording, and at once when pausing or resuming. Every update costs a
  little battery, so not every second.
- An update comes with a new GPS position, because timers can stand still while the screen is off. Without GPS the
  figures wait, and are right again at the next position.
- The figures are also visible on the lock screen, unless the runner hides notifications there. They show no
  location.
- Updates make no sound. A failed update never affects the recording.
- Android 7 shows no notification during a run now, and that stays so.

### Export

This changes two decisions of [intent-007](../intent-007-local-backup/intent.md): that every backup has a
password, and that it can be saved in a folder. [ADR 009](../../adr/adr-009-optional-backup-password.md) has the
reasons.

- **Name:** the app and the website call the file with all runs an **export**, no longer a backup. New files are
  named like `draf-export-2026-12-26.zip`. Backups made before 1.0 can still be restored.
- Runs stay in Draf's private storage. An export exists only when the runner makes one.
- **Export page:** why an export matters, the last export, a switch "Protect with a password" and one main
  button, **Export runs**. Restoring stays below it, and "Export password" shows only if the phone has one.
- **The text says** that the runner needs this file to get the runs back on another phone or after
  uninstalling Draf, and should keep it outside the phone.
- **The switch** is on by default, and Draf remembers it. With it off, a warning shows that anyone with the file
  can see all routes, including where the runner lives.
- **With a password,** Draf creates and checks it at the first export, as now. Later exports use the same one.
- **When the export is ready,** a window like the one for sharing a run appears: "Your export is ready", a green
  **Share** with the same icon, and **Close**, which is not green. Share opens Android's share menu.
- **Saving in a folder is removed.** The runner stores the file with an app from the share menu. Which apps that
  menu has, also for storing on the phone itself, depends on the phone.
- **After sharing,** Draf asks whether the file was saved, as now, because Android does not tell. Only "yes" counts
  as an export. Closing the window without sharing does not count, and removes the file.
- **Restoring** also accepts a Draf file without a password, and then does not ask for one. Other files are
  still refused.
- The reminder from five runs without an export stays.

### Onboarding

- A fourth step, "Your runs are only here", after battery usage. It explains in a few lines that the runs are only
  on this phone and that an export is needed for another phone. There is nothing to set up.
- Runners who update do not see it.

### Sharing a link

- When the link is ready, a window appears over the page of the run: "Your link is ready", until when it
  works, and two buttons side by side: **Copy link** on the left and a green **Share** on the right, with the
  common share icon. Share opens Android's share menu. **Close** below them is not green.
- The card on the page of the run has the same two buttons for as long as the link works. "Remove link" stays.
- The icon and the text are both inside the button. The message holds only the link, as now.
- The window appears once per new link. If the runner left the page while the link was made, there is no
  window; the card has the buttons.

### Website

- Dutch versions of the home page and the installation page at `draf.run/nl/`. `draf.run` stays English.
  Every page links to its counterpart at the top, and tells search engines which languages exist. There
  are no redirects or scripts.
- The features give more attention to exporting and private sharing. The texts say that an export is encrypted
  unless the runner turns that off, and use Go and 2 seconds.
- "Why Draf" links to the owner's
  [blog post about the start of Draf](https://www.marcmathijssen.nl/2026/12/25/draf/). The English page
  says that it is in Dutch.
- A roadmap replaces the note "And later?". It has no dates or promises, and nothing on it is built now:

  | Item | Text |
  |---|---|
  | Encrypted online backup | Optional, and we can't see your runs. |
  | External heart rate monitors | Connect one to see your heart rate with your run. |
  | Anonymous usage statistics | Only if you turn them on. They help improve Draf and contain metrics only, never your runs. |
  | An image of your run | Made to share on social media. |

- A section "Test Draf with me", also in the menu, asks runners with an Android phone to help. Testers
  report on GitHub through a short form: phone model, Android version, Draf version and what happened,
  in English or Dutch. The section and the form say that issues are public, ask not to post real routes,
  GPX files, exports or links to shared runs, and send security problems to `SECURITY.md`.

### Shared runs

- The pages of `share.draf.run`, including the privacy page, are in Dutch for a browser set to Dutch and
  in English for every other browser, without a switch. The preview in chat apps stays in English.

### README and `src/web`

- `src/web` keeps its name, page title, Docker service and paths. The README describes it as the test
  dashboard for GPX files and the pages of shared runs. Later the dashboard is also for managing the
  platform and for debugging runs that runners choose to send. It never gives access to other runs.
- The README drops the features, the privacy section and the story behind Draf. It keeps the parts of the
  project, development, releases, security checks and documentation, and links to the website for
  installing.

### Architecture, dependencies and costs

- No new packages, Android permissions or costs. If building shows that a package is needed after all, the
  owner decides.
- ADR 009 was accepted together with this intent.
- **For later:** ADR 003 plans statistics with a row per run, under a fixed ID per runner. That does not
  fit "anonymous" and "never your runs". A new ADR must decide what is collected before anything is
  built.

## Exclusions

- Building anything on the roadmap, and choosing what statistics contain.
- Other languages than English and Dutch, and a Dutch test dashboard.
- Signing up for a test in Google Play.
- Icons for separate apps, such as WhatsApp. Android's share menu covers them.
- Automatic backups, saving in a folder, and restoring during the onboarding.
- Encrypting the database on the phone.

## Mockups

- [All screens of the app](designs/app.html): start screen, settings, export, onboarding, sharing and the notification
- Website: [home page in English](designs/site-en.html), [home page in Dutch](designs/site-nl.html) and
  [installation page in Dutch](designs/install-nl.html). The English installation page only gets the new
  menu and Go instead of Start.

## Acceptance criteria

1. With tag `v0.7` as the newest, the next version is `1.0.0`; after `v1.0.0` it is `1.0.1`. The APK build,
   the release and the website accept these numbers, and old releases are still cleaned up in the right
   order.
2. The gear opens the settings, which show the language, Export and the version. Every way back works as
   decided, also with Android's back button. The gear is not there during a recording.
   Go starts a recording in both languages, and holding Stop for 2 seconds ends it, but 1.9 seconds does not.
3. A phone set to Dutch starts in Dutch, including the onboarding; a phone in any other language starts in
   English. A choice in the settings works at once and survives a restart.
4. If storing the choice fails, the app keeps working and says so.
5. `draf.run/nl/` and `draf.run/nl/install.html` exist. A test fails if a page misses a section, a link, a
   download detail or the link to its counterpart.
6. The website has the features, blog link, roadmap and call for testers as described, in both languages,
   without sideways scrolling at 320 pixels wide.
7. The button for testers opens the form on GitHub, with the warning about real routes.
8. The pages of shared runs follow the browser language; links that were shared before still open.
9. The README has no features or privacy section, describes `src/web` as decided, and the links to its
   security checks still work.
10. No text says that Draf already has something from the roadmap.
11. An export with a password can be restored exactly as before. An export without one opens in 7-Zip without a password,
    and restoring it into an empty app gives back all stored data exactly.
12. The switch is on at first and is remembered. With it off, the warning shows before exporting.
13. A damaged export without a password, or another kind of file, changes nothing or skips only the damaged runs,
    with the same messages as now.
14. A password is never logged, and an export without a password never contains or shows one.
15. The onboarding has four steps. The fourth asks for nothing, and Skip works in every step.
16. The export page and the onboarding both say that the file is needed for another phone.
17. After creating a link, the window shows both buttons and they work; the card has the same buttons until the
    link expires or is removed.
18. No readable run data is left in temporary files after success, failure or a restart. A file that was shared
    with another app is removed within the time that already applies.
19. No text says that every export is encrypted.
20. The app and the website say "export" everywhere, except for the online backup on the roadmap. A backup made with
    0.7 can still be restored.
21. When the export is ready, only Share and Close are offered. A "no" after sharing, or closing without sharing,
    does not count as an export.
22. While recording with the screen off, the notification shows the distance and time of the run, at most about 5
    seconds old while GPS works. Paused, it shows the final figures of that moment.
23. No update comes after the run has stopped, and none can start the notification again. If updating fails, all
    positions are still saved.

The notification with the screen off, exporting with and without a password, restoring both, and
the share menu also need a check on a real phone, with steps in the pull request.

## Open questions

- The Dutch names of menus on the installation page come from
  [Google's help](https://support.google.com/android/answer/17588095?hl=nl) and Android's own source. The
  Dutch name of Samsung's Auto Blocker could not be confirmed, so the page uses the English name and says
  that it can differ. The owner can correct it after a look at a Dutch Samsung phone. This does not stop
  the build.
