# Intent: Version 1.1, with encrypted cloud backup, monthly statistics and a share image

- **ID:** intent-022
- **Status:** approved
- **Date:** 2026-12-27
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-27
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md),
  [ADR 008](../../adr/adr-008-shared-runs-on-azure.md),
  [ADR 009](../../adr/adr-009-optional-backup-password.md),
  [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md)

## Problem

- Runs are only on the phone. A runner who forgets to export loses them with the phone.
- Go starts the run at once, often before GPS has a position and before the runner is ready.
- The app shows single runs, but not how much someone ran in a month.
- A run can be shared as a link, but not as an image for social media.

## Desired outcome

Draf 1.1.0 backs up runs by itself for runners who turn that on, without us being able to see them. A run starts when the
runner is ready. Runners see their totals per month, and can share an image of a run that shows where it comes from.

## Affected users and systems

- Runners, and people who see a shared image.
- The app, the API, the Azure template, the website, the privacy page and the documentation.
- The pages of shared runs, existing links, exports and the way positions are recorded do not change.

## Decisions

### Version

Everything ships in one pull request. `SERIES` becomes `1.1`, so merging it releases `1.1.0`.

### Encrypted cloud backup

[ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md) has the encryption, the storage and the clean-up.

- **Name:** the app, the website and the privacy page call it **encrypted cloud backup**, in Dutch "versleutelde
  cloudback-up". Buttons can be shorter, such as "Set up backup". This document says "cloud backup" for short.
- **Optional:** off until the runner turns it on in Settings, under a new row **Encrypted cloud backup**. It is not
  in the onboarding. Export stays as it is.
- **Set up:** a short explanation, then a new password that Draf shows once. The runner enters its last 5 characters, as
  for exports. Only then does anything go online, and all runs on the phone are uploaded.
- **Automatic:** each run is uploaded when it is stopped, over Wi-Fi or mobile data. If that fails, Draf tries again each
  time it is opened. It never uploads during a recording. Uploading while Draf is closed is not possible.
- **Runs from a restored export** are uploaded too.
- **Status:** the settings row and the page show the last backup and how many runs are waiting. The start
  screen shows a message only if a run has been waiting for more than a week.
- **Dismissing:** the runner can dismiss that message and the export reminder. Both stay away until Draf is opened again:
  when it starts, or when the runner comes back to it from another app or the home screen. For the export reminder, this replaces
  **Later**, which hides it for a week. It still starts at five runs that are not in an export.
- **Restore:** only the password is needed. Draf adds the missing runs, turns cloud backup on and continues with the
  same backup and password. Runs that were only on this phone are uploaded. A run that is damaged is skipped and counted, as with
  exports.
- **Wrong password:** no backup is found. The message says to use the backup password, not the export password, and that
  backups are removed after about a year without use.
- **Deleting an activity** also deletes it from the backup. Without a connection, Draf does that later. The dialog says so.
- **Turning off** deletes the whole backup, after a confirmation. If the server does not confirm it, backup stays on and
  Draf says so. The runs stay on the phone.
- **New password:** all runs are uploaded again, and then the old backup is deleted.
- **Another phone** with the old password stops uploading after either of these, and says that the backup was turned off or got a
  new password.
- **Inactivity:** backups are deleted after about a year without contact. Opening Draf counts as contact, at most
  once a day. If the runner returns later, Draf uploads all runs again.
- **Password no longer readable on the phone:** Draf asks for it again, or lets the runner make a new one.
- **Export reminder:** does not appear while cloud backup is on and works. If runs have been waiting for more than a week, it
  can appear again. Texts that say that runs are only on this phone are not shown when that is not true.

### Limits

Starting values, all settings of the API:

| Limit | Value |
|---|---|
| One run | 5 MB |
| One backup | 1 GB |
| New backups | 5 per day from one IP address, 50 per day in total |
| Uploads | 1,000 per day for one backup, 5,000 per day in total |

At a limit, the remaining runs wait and Draf tries again later. A switch stops new uploads; restoring and deleting keep
working. As with shared runs, IP addresses are only used as a scrambled counter that is gone within about two days.

### Go and Start

- Go asks for permissions as now, and then opens the recording screen at 0:00 and 0.00 km. It shows the GPS status and
  a large **Start** button.
- Start works at any time, also without a good GPS signal. The time and distance begin there.
- Before Start, nothing is stored: no activity and no positions. There is no notification.
- GPS only searches while this screen is visible. It stops when the runner locks the phone or changes to another app, and
  continues when they return.
- **Back**, also Android's own, returns to the start screen and turns GPS off.
- Pausing, resuming and stopping do not change.

### Monthly statistics

- A chart icon on the start screen, left of the gear, opens the page. Screen readers announce it as "Statistics".
- It opens on the current month and shows the distance, the time, the average pace and the activities of that month.
- Arrows and swiping change the month: the left arrow is earlier, the right arrow is later. Swiping turns the page as
  usual: a swipe to the right shows the earlier month (confirmed by the owner on 2026-12-27). The range is from the month of the first run up to
  the current month. At the ends, the arrow is disabled.
- **Time** is the time in the activity list, not the moving time. **Average pace** is the total time divided by the total
  distance, of the runs that have a distance. Without distance, it shows a dash.
- A run belongs to the month of its local start date.
- A month without runs shows "No activities in this month."
- The rows are those of the start screen. Back from an activity returns to the same month. If the runner deletes
  the activity, the totals change too.
- Everything is calculated on the phone.

### Share image

- The share screen offers both. **Create image** is the main option: it comes first and is the only green button. **Create link**
  is below it. They follow the same "Hide start and finish"
  setting, which is on each time, as now.
- **Share run** stays on the activity page when a run already has a link. The share screen then shows the buttons of that
  link instead of Create link, so that the runner can still make an image.
- **Create image** makes the image and then opens Android's share menu by itself. Behind it is a page with the exact image and
  **Share again**, for a runner who closes the menu or wants to share it in another app too.
- The menu does not open by itself if the runner went back or left Draf while the image was being made. If they only left Draf,
  the page with the image is there when they return.
- **The image** is a PNG of 1080 × 1920 pixels, made on the phone:
  - the map at the top, with the route, start and finish marks and "© OpenStreetMap contributors";
  - below it the distance in the largest type, then the time and the average pace, of the whole run;
  - at the bottom the Draf logo, "The privacy-first run tracking app" and `draf.run`. In Dutch: "De hardloopapp die je
    privacy vooropstelt".
- It never shows the date, the time of day, a name or that a part of the route is hidden. The map is centred on the shared part, so
  that the frame does not give away the hidden part.
- The text size of the phone does not change the image. The file has a neutral name and no extra data.
- **Too short to hide the ends:** the image has the figures without a map.
- **The map does not load:** a message with **Try again**, and no image. After 30 seconds without an answer, this counts as failed.
- Our server is not involved. The file is removed within the time that already applies to shared files.

### Website and privacy page

In English and Dutch:

- The features get cloud backup and the share image. Both leave the roadmap; the other two plans stay.
- Texts that say that runs are only on the phone, or that an export is the only way to get them back, mention the cloud backup.
- The privacy page also covers the cloud backup: what is stored, that we cannot read it, what we can see (IP addresses during
  requests, and the number, size and upload time of files), when it is deleted, and who hosts it.
- The layout does not change, so there are no mockups of the website.

### Architecture, dependencies and costs

- No new packages or Android permissions. If building shows that one is needed, the owner decides.
- The map of the image comes from the map library that the app already has, and the image from the drawing library. Both can
  produce images, but this must be proven in a real build early on.
- The backup uses the existing site and storage account, with a new container. The target stays about €5 per month, with the
  existing budget alert.
- **The owner runs the updated Azure template once before merging,** because merging also publishes the API. The guide in
  `infra/` gets the steps. Without them, the API answers that backup is not available and shared runs keep working.

## Exclusions

- Accounts, sync between phones, and a history in the browser.
- Uploading while Draf is closed.
- A separate clean-up app with a timer.
- Graphs, yearly totals and goals in the statistics.
- Other image sizes, themes, or choosing what is on the image.
- Heart rate monitors and usage statistics from the roadmap.

## Mockups

[All screens and the share image](designs/app.html).

## Acceptance criteria

### Encrypted cloud backup

1. Without setting it up, the app never contacts the backup API, and the onboarding does not mention it.
2. After setup, all runs are uploaded. A run that is stopped is uploaded without further action; if that fails, it is uploaded the
   next time Draf is opened. Nothing is uploaded during a recording.
3. Everything that reaches the server is encrypted, and tests show that no request, log or stored file has the
   password, the encryption key, a position, a date or a distance.
4. With only the password, an empty app gets back all stored data exactly, and then backs up new runs to the same backup.
5. Restoring twice adds nothing twice. A damaged or swapped file is skipped and counted. A wrong password changes nothing.
6. Deleting an activity removes it from the backup, also if there was no connection at first.
7. Turning off deletes all files of that backup, and only of that one. If it fails, the app says that the backup still exists.
8. With a new password, the old backup is deleted only after every run is uploaded. If this is interrupted, it continues later.
9. A second phone does not bring back a backup that was turned off or replaced.
10. Backups without contact for 12 months are deleted; one with contact a day less than that stays completely. Clean-up runs at most once a
    day, stays within its limit per request, and never makes a request fail.
11. A request with the wrong access key cannot read, add, delete or renew anything. The limits hold, also for requests at the same
    time, and the switch stops only new uploads.
12. Shared runs and their limits work as before.

13. Dismissing the message about waiting runs or the export reminder hides it until Draf is opened again. It then shows again if
    its reason still applies.

### Go and Start

14. Go shows 0:00 and the GPS status. Leaving without Start creates no activity, stores nothing and turns GPS off.
15. After Start, the time and distance begin at zero, and positions from before Start are not in the run.
16. GPS stops when the app leaves the screen before Start, and searches again when it returns. A crash before Start leaves
    nothing to recover.

### Monthly statistics

17. The totals are right for a month with several runs, without runs, and with a run without GPS points. The pace is weighted by distance.
18. A run that starts before midnight on the last day belongs to that month, also after travelling to another time zone.
19. Arrows and swiping give the same result and stop at both ends. Back from an activity returns to the same month.

### Share image

20. The image is 1080 × 1920 and has the map, the figures, the map credit and the Draf texts, in the language of the app.
21. With hiding on, neither the image nor its file has a hidden part of the route. The image on the page is the one that is shared.
22. After Create image, the share menu opens once without another tap. Closing it leaves the page with the image, and Share again
    opens it again. It does not open after the runner went back or left Draf.
23. A run that already has a link can still be shared as an image.
24. If the map fails or does not answer, the runner can try again, and no image with an empty map can be shared.
25. No request about the image goes to our server.

### In general

26. All new texts exist in English and Dutch. No text promises more than is true about where runs are or when backups are deleted.
27. Updating from 1.0 keeps all runs, settings and links.

The backup on two phones, GPS before Start, and the share image in at least one other app also need a check on a
real phone, with steps in the pull request.

## Open questions

None. The Dutch slogan and all other texts can still be changed with the approval of the mockups.
