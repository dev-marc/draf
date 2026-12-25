# Intent: Share a run with a link

- **ID:** intent-018
- **Status:** approved
- **Date:** 2026-12-25
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-25
- **Relevant ADRs:** [ADR 008](../../adr/adr-008-shared-runs-on-azure.md),
  [ADR 003](../../adr/adr-003-phone-first-storage.md),
  [ADR 001](../../adr/adr-001-azure-storage-persistence.md)

## Problem

A runner can only share a run as a GPX file. Most people cannot open one, and the file shows
the exact start and finish, often the runner's home. Draf also has no way for people to
discover it through the runs of others.

## Desired outcome

A runner shares a run as a link that opens in any browser, without an account and without
having to show where they live. The link stops working after 7 days. People who open it can find out
what Draf is and where to get it.

## Affected users and systems

- Runners who use the Android app: the list, the activity page and a new share screen.
- Anyone who opens a shared link.
- The owner, who sets up Azure and the domain once.
- New: a web page, an API, an Azure environment and a publishing workflow.

## Decisions

### Sharing in the app

- The activity page gets a **Share run** button, above **Download GPX**. Activities without GPS
  points do not have it.
- It opens a share screen with a preview of the route, the trimming choice and the line
  "Anyone with this link can see this run for 7 days." It links to the privacy page.
- **Create link** encrypts the run on the phone and uploads it. The activity page then shows
  until when the link works, with the buttons **Share link** (Android's share menu),
  **Copy link** and **Remove link**.
- Each run has at most one active link. To change the trimming, the runner removes the link and
  shares again, which gives a new link.
- In the list, a run with an active link has a link icon. Screen readers say "shared". The icon
  disappears when the link has expired or was removed.
- Without internet, or when a limit is reached, the app says that sharing does not work now.
  Nothing changes on the phone.

### Trimming

- Trimming is on each time the share screen opens. The runner can turn it off for that run; the
  screen then warns that the exact start and finish are visible.
- It cuts the start **and** the end by 200, 400 (default), 600, 800 or 1,000 metres along the
  route, plus a random extra of up to 100 metres at each end. The total never goes above 1,000
  metres per end, so 1,000 has no random extra.
- The random extra is chosen once for each run and kept on the phone, so sharing again does not
  reveal more.
- The preview shows what stays visible. A route that passes the runner's home halfway still
  shows that part; the runner has to notice it there.
- If nothing is left after trimming, the run is shared with its statistics but without a map.
- The coordinates of the cut parts are never uploaded.

### Removing a link

- **Remove link** asks for confirmation. The link stops working at once and the file is deleted.
- Without internet the app shows an error and the link stays listed.
- Deleting an activity also removes its link. Without internet the activity is deleted at once,
  and the app removes the link the next time it is opened with a connection.
- The right to remove is a random delete code that only that phone has. Backups contain no links
  or delete codes. If the phone is lost, the link stays until it expires.

### The shared page

- The address is `https://share.draf.run/#<id>.<key>`. Browsers do not send the part after `#`.
- It looks like the activity page: map, distance, times, pace, elevation, charts and splits, all
  for the **whole** run. It has no buttons to download or delete.
- The OpenStreetMap map is on by default, with the note that OpenStreetMap sees the visitor's IP
  address. If the map fails, the route is drawn as a line.
- It leaves out the date, start time, name and device. The app does not send them.
- At the top is a closed panel with "Draf: the privacy-first run tracking app" and "What is
  Draf?". Opened, it explains Draf and has the button **Get Draf for Android**, which links to
  `https://draf.run/`.
- A link that is expired, removed or incomplete shows "This run is no longer available", with the
  panel open. The page gives no reason. If the page cannot reach the API, it says so and offers
  to try again.
- The page is in English, with a complete Dutch translation that cannot be chosen yet.
- It has no cookies or analytics, and asks search engines not to index it.

### Privacy page

- `https://share.draf.run/privacy.html` says what is stored, for how long, who else is involved
  and how to contact the owner. The shared page and the share screen link to it.
- Contact for privacy: `marcmathijssen+draf@gmail.com`, chosen by the owner. Security problems
  and bugs go through GitHub. The page warns against posting a share link in a public issue.
- The owner checks the text. The agent cannot give legal advice.
- The README and the privacy text on `draf.run` also mention sharing.

### Limits

- At most 5 MB per run, 20 uploads per hour from one IP address and 200 uploads per day in total.
- A switch in the Azure settings stops new uploads. Existing links keep working and can still be
  removed. The limits are settings too, so changing them needs no new app version.
- IP addresses are stored only as a keyed hash that differs every hour, and are normally gone
  within two days.

### Azure setup

- A Bicep template creates everything in West Europe: the Static Web App on the free plan, the
  storage account, the rules that delete old files, the settings and a budget alert by email.
- A guide describes each step for the owner, using Azure Cloud Shell in the browser: the resource
  group, the template, the DNS record, the GitHub secret, a first test, the switch, deleting one
  reported run, and removing everything again.
- A GitHub Actions workflow tests the page and the API, and publishes them after a merge to `main`.

### Text

New text in the app. The page texts are in the mockups; the build adds the Dutch translation.

| Where | English | Dutch |
|---|---|---|
| Button | Share run | Activiteit delen |
| Trimming | Hide start and finish | Start en finish verbergen |
| Trimming, explanation | Cuts a part off both ends of the route, plus a random extra, to make it harder to find out where you live. | Haalt aan beide kanten een stuk van de route af, plus een willekeurig extra stuk, zodat moeilijker te achterhalen is waar je woont. |
| Trimming off | Everyone with the link sees exactly where you started and finished. | Iedereen met de link ziet precies waar je begon en eindigde. |
| Too short | This route is too short to hide the start and finish. It is shared without a map. | Deze route is te kort om start en finish te verbergen. Ze wordt zonder kaart gedeeld. |
| Who can see it | Anyone with this link can see this run for 7 days. | Iedereen met deze link kan deze activiteit 7 dagen zien. |
| Confirm | Create link | Link maken |
| Active link | This run is online until {{date}}. | Deze activiteit staat online tot {{date}}. |
| Buttons | Share link / Copy link / Remove link | Link delen / Link kopiëren / Link verwijderen |
| Remove, title | Remove link? | Link verwijderen? |
| Remove, text | Nobody can open this link after this. The run stays on your phone. | Niemand kan deze link hierna nog openen. De activiteit blijft op je telefoon. |
| Sharing fails | Sharing does not work now. Check your internet connection or try again later. | Delen werkt nu niet. Controleer je internetverbinding of probeer het later opnieuw. |
| Removing fails | The link is still online. Check your internet connection and try again. | De link staat nog online. Controleer je internetverbinding en probeer het opnieuw. |
| Delete activity, extra line | Its shared link is removed too. | De gedeelde link wordt ook verwijderd. |

### Architecture, dependencies and costs

- [ADR 008](../../adr/adr-008-shared-runs-on-azure.md) has the architecture. Runs are encrypted
  with AES-256-GCM.
- New packages: `expo-crypto` in the app, for encryption, and `Azure.Storage.Blobs` in the API.
  Android's share menu for a link is part of React Native, and the browser can decrypt by itself.
- Expected costs are only the storage account and should be very low. Current prices were not
  checked; the setup guide will state them. The free plan of Static Web Apps has no monthly
  price.

### Filled in while writing

The agent added these while writing; the owner approved them with the intent:

1. The API keeps its upload counters as small files in Blob Storage. The Table Storage package
   that was mentioned in the interview is then not needed.
2. The random extra stays the same when a run is shared again (see Trimming).
3. The shared page does not say that a route was trimmed. The start and finish marks are at the
   ends of the visible part.
4. A high or critical finding in the packages of the page or the API stops publishing them, like
   the rule for the app in ADR 006.
5. The shared page is always dark, like the app.

## Exclusions

- Accounts, a list of everyone's shared runs, comments and view counts.
- Another lifetime than 7 days, or extending a link.
- Removing a link from another phone, or by a visitor.
- Cloud backup, statistics and the dashboard.
- Opening a shared link in the Draf app.
- A preview image of the run in chat apps. They show only a general Draf title.

## Mockups

[Mockups of all changed and new screens](designs/share-run.html), with a made-up run and map.

## Acceptance criteria

1. A finished run with GPS points can be shared, and its link opens on another device without
   signing in.
2. With trimming on, the uploaded data contains no coordinate within the chosen distance of the
   start and finish, measured along the route. Each end is cut by at least that distance, by at
   most 100 metres more, and never by more than 1,000 metres.
3. With trimming off, the whole route is visible, after the warning was shown.
4. The figures, charts and splits on the page are the same as on the activity page.
5. The uploaded data contains no date, clock time, name or device, not even after decrypting.
6. The server receives neither the key nor the readable run. A file from storage cannot be
   opened without the link.
7. After exactly 7 days the API refuses the run, also if its file still exists. The rule that
   deletes the file is part of the template.
8. **Share link** opens Android's share menu and **Copy link** copies the complete link.
9. Removing a link needs the right delete code, works at once and deletes the file. Without
   internet the app says that the link is still online.
10. Deleting a shared activity removes its link, also when the phone was offline at that moment.
11. The icon appears in the list only for runs with an active link.
12. If the upload succeeds but its answer is lost, trying again does not leave a second link
    online that the runner cannot remove.
13. Uploads above a limit are refused, and the switch stops new uploads only.
14. The page opens with the map on and the panel closed. An unavailable link shows the message
    with the panel open.
15. The privacy page is reachable from the shared page and the share screen.
16. The owner can set up the environment by following only the guide.
17. The screens match the mockups, and all text is in both translation files.

## Open questions

- Whether publishing a .NET 10 API to the free plan works in practice. Microsoft's pages disagree
  on whether it is supported. The build tests this first; if it fails, the owner decides on
  another option.
