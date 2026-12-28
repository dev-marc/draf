# Intent: Version 1.2.1, with moving time everywhere and a menu on phones

- **ID:** intent-024
- **Status:** approved
- **Date:** 2026-12-28
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-28
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md),
  [ADR 004](../../adr/adr-004-github-pages-project-site.md),
  [ADR 006](../../adr/adr-006-security-checks-gate-releases.md),
  [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md). None of them changes.

## Problem

- The activity list and Statistics show the total time, the detail page shows both, and sharing starts with the moving time.
  The same figure also has different names.
- For a run without altitude data, the detail page shows dashes and empty parts.
- On a phone, the menu of the website takes several lines. The first image shows a recording, not what a runner gets from it.
- The menu says "Plans", but the section is a roadmap.
- The README does not show whether the Android app builds, and "Own code" does not say that it is a security check.

## Desired outcome

Moving time and moving pace are the figures of a run everywhere. The total time and average pace are details. The website works
well on a phone and first shows the activity list. The badges in the README are clear.

## Affected users and systems

- Runners, people who open a shared run, visitors of the website, and the owner on GitHub.
- The app, the page of shared runs, the website, the workflows, the README and the documentation.
- Recording, GPX files, exports, the cloud backup, the API and the Azure template do not change.

## Decisions

### Moving time and moving pace

- The activity list and Statistics show the moving time and moving pace. The total time and average pace are only on the detail
  page and in the existing share option "Total time and average pace", which stays off at first.
- The live clock on the recording screen and in the notification does not change and keeps the name "Time". Standing still can
  only be recognized afterwards, so the clock can end higher than the moving time in the list.
- These names are the same in the app, the shared image and the page of shared runs:

  | English | Dutch |
  |---|---|
  | Moving time | Beweegtijd |
  | Moving pace | Beweegtempo |
  | Total time | Totale tijd |
  | Average pace | Gemiddeld tempo |

- The detail page shows the distance, then moving time and moving pace, then total time and average pace, and then the elevation.
- The pace chart and the splits already use the moving time. They keep their short headings "Pace" and "Time".
- The app stores the moving time of each run on the phone, in a new column. It calculates it in the background for existing and
  restored runs, with the analysis that it already has. No recorded data changes.
- While the moving time is not known, or cannot be calculated, the list shows a dash for the time and the pace. Statistics counts
  the distance of that run, but leaves the run out of the moving time and moving pace.
- A run without GPS points still shows its total time on the detail page.

### Without altitude data

- The detail page does not show elevation gain and loss, the elevation chart and the column "Climb".
- The share screen does not show the option "Elevation" and its label, and the image and link have no elevation. The saved choice
  does not change for other runs. If elevation is the only figure in the saved choice, the distance is shared for this run.
- A flat run that does have altitude data still shows 0 m.

### Website

- "Roadmap" replaces "Plans" and "Plannen" in the menu, and is the heading of the section, in both languages. The text becomes
  "This roadmap has no dates or promises. None of this is in Draf yet." and "Deze roadmap heeft geen data of beloftes. Niets
  hiervan zit al in Draf."
- The first image shows the activity list. The recording screen moves to "What Draf does", next to the export screen.
- Up to 760 px wide, all six pages have a square button with three lines on the right, in the style of the settings button in the
  app. It opens the five links and the choice of language below the header, and then shows a cross.
- The menu works without scripts. After a link to a part of the same page it therefore stays open, above that part. Wider
  screens keep the current menu.

### GitHub

- The workflow "Own code" becomes "Security", and `own-code.yml` becomes `security.yml`. The release check that waits for it and
  the current documentation change along. Older intents and the ADRs keep the old name.
- The README has the badges "Android app", "Security" and "Packages", in that order. The first shows the last build on `main`.

### In general

- Everything ships in one pull request. `SERIES` stays `1.2`, so merging it releases `1.2.1`.
- There are no new dependencies, costs or architecture decisions.

## Out of scope

- A live moving time during a run.
- Changing links that are already online. Their figures stay, with the new names.

## Mockups

- [App](designs/app.html): the start screen, Statistics, the detail page and the share options.
- [Homepage in English](designs/home-en.html) and [in Dutch](designs/home-nl.html). Open them on a phone, or in a narrow window,
  to try the menu.

## Acceptance criteria

1. For a run with a stop, the list, Statistics and the detail page show the same moving time and moving pace.
2. The total time and average pace appear in the app only on the detail page and in sharing.
3. The live clock and the notification work as in 1.2.0.
4. After updating from 1.2.0, and after restoring an export or cloud backup, existing runs get their moving time without any
   action. Until then they show a dash. All runs, settings, links and backups are kept.
5. Statistics leaves a run without a known moving time out of the time and pace, but counts its distance.
6. The four names are the same everywhere in each language, also for screen readers.
7. A run without altitude data shows nothing about elevation on the detail page, on the share screen, in the image and behind the
   link. Something can always be shared. A flat run with altitude data shows 0 m.
8. The menu and heading say "Roadmap" in both languages. "Plans" and "Plannen" no longer describe what is coming.
9. The activity list is the first image on both homepages, and the recording screen is in "What Draf does".
10. Up to 760 px, the menu opens and closes by touch and keyboard on all six pages. No page is wider than a screen of 320 px.
    The website still has no scripts.
11. The README shows the three badges with working links. A release still needs a successful check of Draf's own code.

An update over 1.2.0 on a real phone, and the badge "Security" after merging, can only be checked by the owner.

## Open questions

- None. The badge "Security" has no status until its first run on `main`. If GitHub has open CodeQL alerts, they may keep an old
  configuration of `own-code.yml`, which the owner then deletes there once.
