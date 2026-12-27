# Intent: Version 1.2, with names, a map setting, choices when sharing and Google Play

- **ID:** intent-023
- **Status:** draft
- **Date:** 2026-12-27
- **Approved by:** –
- **Approval date:** –
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md),
  [ADR 004](../../adr/adr-004-github-pages-project-site.md),
  [ADR 005](../../adr/adr-005-build-and-sign-in-github-actions.md),
  [ADR 008](../../adr/adr-008-shared-runs-on-azure.md),
  [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md),
  [ADR 011](../../adr/adr-011-app-bundle-and-shared-key-for-google-play.md) (proposed),
  [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md) (proposed)

ADR 011 and ADR 012 must be accepted before anything is built on them.

## Problem

- Google Play needs another file than the APK that Draf releases now.
- Runs only have a date and time, and the list does not show the pace.
- The choice for the map is hidden on the activity page, and sharing a run requires the map.
- The share image is very tall, and the runner cannot choose what is on it.
- The website does not say clearly that Draf is free, has no way to sign up as a tester, and looks bare when someone shares it.
  Information about privacy is split between the homepage and `share.draf.run`.
- The style guide is still that of Run Club Zundert.

## Desired outcome

Draf 1.2.0 is ready for a test in Google Play, and can still be installed without Google. Runs have a name. Runners decide once
whether they want the map, and decide for each run what they share. The website is clear about the price, the ways to install
and privacy.

## Affected users and systems

- Runners, people who see a shared run, and visitors of the website.
- The app, the page of shared runs, the website, the release workflow, the style guide and the documentation.
- Recording, the encryption, the API and the Azure template do not change.

## Decisions

### Version and Google Play

- Everything ships in one pull request. `SERIES` becomes `1.2`, so merging it releases `1.2.0`.
- Each release also gets a signed `draf-<version>.aab`, as ADR 011 describes. A pull request gets one too, as a build artifact.
- The AAB is checked like the APK: signing key, version, build number, permissions and manifest.
- The build guide explains the steps for the owner: supplying the key, uploading the AAB and what Google Play asks for.

### Names

- Every run has a name, also existing ones. Draf gives it one that fits the local start time:

  | Start | Names |
  |---|---|
  | 05:00–08:59 | Sunrise Run, Rooster Run, Dawn Run, Espresso Run |
  | 09:00–11:59 | Morning Run, Coffee Run, Fresh Run, Kickstart Run |
  | 12:00–13:59 | Lunch Run, Noon Run, Sandwich Run, Recharge Run |
  | 14:00–17:59 | Afternoon Run, Daylight Run, Escape Run, Cruise Run |
  | 18:00–21:59 | Sunset Run, Evening Run, Twilight Run, Unwind Run |
  | 22:00–04:59 | Midnight Run, Moonlight Run, Owl Run, Starlight Run |

- The names are the same in English and Dutch. The choice looks random, but follows from the run itself: it never changes, and is
  the same after restoring on another phone.
- The runner can change the name on the activity page, to at most 60 characters. An empty name gives the one from Draf back. Only a
  name that the runner chose is stored.
- The name is in the list, on the activity page, in GPX files, in exports and in the encrypted cloud backup. After a change, Draf
  uploads that run again. It does not count as missing from an export.
- Older versions of Draf can still read new exports and backups, but ignore the names. Restoring does not change the name of a run
  that is already on the phone.

### Pace in the list

The rows on the start screen and in Statistics show the average pace after the total time. A run without distance shows a dash.

### Map

- **Settings** get one switch, **Show map**, with the explanation about OpenStreetMap. It is off at first. Runners who had
  "Always show map" on keep it on.
- **Onboarding** gets a step between battery and export. It shows the same made-up run without and with a map, and the runner
  chooses one. "Without map" is selected at first and stays after skipping. The examples are pictures in the app, so
  this step contacts nobody. Existing runners do not see the onboarding again.
- **The activity page** has a switch **Show map** that starts at the setting. Changing it counts only for this visit.
- **Without a map,** the route is a dark line on light green (`#EEFFB8`). This also shows while the map loads or when it fails.

### Sharing

- The share screen has eight switches, for the image and the link alike:

  | Switch | At first | In the link |
  |---|---|---|
  | Date | on | the date |
  | Name | on | the name |
  | Map | follows the setting | the route on the map; otherwise only its shape |
  | Distance | on | the distance |
  | Moving time and pace | on | both |
  | Time of day | off | the local start time |
  | Elevation | off | gain, loss, the elevation chart and the climb of each split |
  | Total time and average pace | off | both |

- What is off is not in the link. Splits and the pace chart need the distance and at least one of the two time switches. The
  elevation chart needs the distance too. Otherwise these parts would still show what the runner turned off.
- At least one of distance, the two time switches and elevation stays on. The last one cannot be turned off, and Draf says why.
- Draf remembers the choices, except the map. **Hide start and finish** is on each time, also without a map.
- Sharing no longer asks for the map. With the map off, nothing about sharing contacts OpenStreetMap.
- Links that already exist keep working and do not change, also not after renaming the run.
- The preview that messaging apps show for a shared link stays the same for every run.

### Share image

- The image is 1080 × 1350 pixels. This replaces 1080 × 1920; there is no choice of size.
- The name is small at the top left, and the date and time of day at the top right. A long name is cut off with dots. If all
  three are off, the strip disappears.
- Below it come the map or the shape, the chosen figures, and the Draf logo with the slogan and `draf.run`. The map gets smaller when
  there are more figures, and what is off leaves no gap.
- If the route is too short to hide its ends, there is no map or shape, as now.

### Website

In English and Dutch:

- **Homepage:** the buttons **Install Draf** and **Become a beta tester**, and "Free, and I plan to keep it that way." at the top. A
  short section Free replaces the section Privacy. The section Download disappears.
- **Beta tester** opens an email to `marcmathijssen+draf@gmail.com`. There is no form.
- **Plans** also list support for Garmin and Wear OS, and importing the export file of Strava. The two existing plans and "without dates or
  promises" stay.
- **Installation page:** first installing the APK, then Google Play through the beta test. It gets everything about downloading: version,
  checksum, signing key, earlier versions and the warning about uninstalling.
- **Privacy page:** `draf.run/privacy.html` and `draf.run/nl/privacy.html` cover the app, sharing, the cloud backup, the website and
  beta testers. They say that the runner chooses what to share. The menu and the footer link to it.
- `share.draf.run/privacy.html` forwards to the new page, so links in installed versions keep working. The app and the page of
  shared runs link to the new address, in their own language.
- **Language:** two flags with EN and NL on every page of draf.run. They lead to the same page in the other language. The flags are drawn
  in the page itself. The page of shared runs keeps following the browser.
- **Social media:** every page has a title, a description and a preview image of 1200 × 630 pixels, in its own language.
- The app screens on the homepage show the new names and pace.

### Style guide

The style guide becomes that of Draf: name, logo, icon and texts, and `draf-` instead of `rcz-` in the names of styles. Colours, fonts and
components do not change. Texts that are only about the club disappear. Mockups of earlier intents stay as they were approved.

### Architecture, dependencies and costs

- No new packages, Android permissions, services or costs in Draf itself. If building shows that one is needed, the owner decides.
- The database gets a column for the chosen name, and settings for the choices when sharing.

## Exclusions

- Uploading to Google Play automatically, the store page, and setting up the Play Console.
- Building support for Garmin, Wear OS or Strava.
- Other image sizes or themes, and a different choice for the image and the link.
- Changing a link that already exists.
- Notices about updates in the app.

## Mockups

- [The app, the share image and the page of a shared run](designs/app.html)
- Website: [homepage](designs/home-en.html), [homepage in Dutch](designs/home-nl.html),
  [installation page](designs/install.html), [privacy page](designs/privacy.html) and
  [preview on social media](designs/social-preview.html)

The installation and privacy pages are drawn in English only. Their Dutch versions get the same layout. The app screens on the mockup of the
homepage are still the old ones.

## Acceptance criteria

### Google Play

1. A release has an APK and an AAB with the same version, build number and signing key. A wrong key, version, permission or manifest in
   either one stops the release.
2. The website and its checksum still point to the APK.

### Names and pace

3. Every run gets a name from the right group, also at the edges of a group and after travelling to another time zone. The name stays the
   same after restarting, restoring and changing the language.
4. A chosen name is in the list, GPX, export and cloud backup, and comes back after restoring. Special characters do not break a GPX file.
   An empty name brings back the name from Draf.
5. An export or backup without names, or with an invalid one, can still be restored. Version 1.1 can read files from 1.2.
6. The average pace in each row fits the distance and time next to it.

### Map

7. On a new install, nothing contacts OpenStreetMap until the runner turns the map on, also not in the onboarding.
8. Updating from 1.1 keeps the choice for the map and does not show the onboarding.
9. The switch on an activity changes only that visit, in both directions. Without a map, the background is light green.

### Sharing

10. For each switch, a test shows that the image and the decrypted link do not have the part that is off.
11. Without the map, the decrypted link has no coordinates, no scale and no hidden part of the route.
12. A run can be shared as an image and as a link without any contact with OpenStreetMap.
13. The choices are remembered, except the map. Hiding the start and finish is on each time.
14. Links made with 1.1 still open.
15. The image is 1080 × 1350 and readable with everything on, with a name of 60 characters and with one figure, in both languages.

### Website and style guide

16. All pages exist in both languages, and the flags lead to the same page in the other language. No page is wider than a small phone.
17. The website still has no scripts, cookies or requests to other hosts.
18. The old address of the privacy page forwards to the new one. No text about privacy says something that is not true about the app.
19. Each page has a title, description and preview image in its own language.
20. The style guide does not mention Run Club Zundert or `rcz` anywhere.

### In general

21. All new texts exist in English and Dutch.
22. Updating from 1.1 keeps all runs, settings, links and backups.

The map, the share image and installing over 1.1 also need a check on a real phone, with steps in the pull request. The AAB can only be
fully checked by uploading it to the Play Console.

## Open questions

- Google's rules for testing with a new account could not be checked. The website therefore does not name a number of testers or days.
