# Draf on the Samsung A56: test checklist

For criteria 10 to 14 of [the app contract](../design/android-app-v1.md#9-acceptance-criteria). Shortest and safest first.
**Do not rely on Draf for a run that matters until parts 5, 6 and 8 pass. Until then, record on your Polar watch as well.**

If a step fails, write down the time and what the screen showed, then continue with the next part.
GPX files show where you live and run: do not put them in the repository or in a public place.

| | |
|---|---|
| Date | |
| APK file name | |
| Android / One UI version (Settings > About phone > Software information) | |

## 1. Install and permissions (10 minutes, at home)

- [ ] Copy the APK to the phone, open it in My Files and install it. Allow installing from this source if asked.
- [ ] Settings > Apps > Draf > Battery is on the default, **Optimised**. Leave it there.
- [ ] Open Draf. It is dark, with a lime DRAF wordmark, a Start button and "Nog geen activiteiten."
- [ ] Tap Start and choose **approximate** location, or refuse. Draf does not start, explains why and offers "Instellingen openen".
- [ ] Allow **precise** location while using the app, tap Start again. Recording starts.
- [ ] Refuse notifications if you want to test that: recording still starts, with a warning. Then allow them in settings.

**Part 1:** ☐ pass ☐ fail. Notes:

## 2. Buttons (10 minutes, outside your door, standing or walking)

- [ ] Tap Start. Time runs, GPS status goes from "Zoeken naar GPS…" to "GPS goed" within about a minute.
- [ ] A notification says "Opname loopt". Tapping it opens Draf.
- [ ] Walk 100 m or more. The distance grows by roughly what you walked.
- [ ] Tap Pauze. The screen and the notification say "Gepauzeerd". Walk 50 m: time and distance stand still.
- [ ] Tap Verder. Time and distance continue, without the 50 m added.
- [ ] Tap Pauze. Stop is exactly where Pauze was, with the hint above it.
- [ ] Tap Stop **briefly**: nothing stops.
- [ ] Hold Stop for about 2 seconds and let go: the bar empties and the activity stays paused.
- [ ] Hold Stop and slide your finger off the button: the activity stays paused.
- [ ] Hold Stop for 3 full seconds: the phone vibrates and the activity appears at the top of the list.
- [ ] The notification is gone.
- [ ] Colours, letters and buttons match the web app. All text is readable.

**Part 2:** ☐ pass ☐ fail. Notes:

## 3. Share the GPX (5 minutes)

- [ ] Tap "GPX downloaden" at the activity of part 2. The Android share sheet opens.
- [ ] Send it to one app (for example My Files, Drive, or mail to yourself). Which app: ____________
- [ ] The file is called `draf-<date>-<time>.gpx`, with the time you started.
- [ ] Open it on your computer in the Draf GPX test screen. The route is right and has a gap where you paused.
- [ ] Does the test screen show elevation? ☐ yes ☐ no (either is fine, but we need to know)
- [ ] Indoors, start, pause at once and stop. If there are no GPS points, the button is disabled and says "Geen GPS-punten".

Distance and total time may differ a little from the app: the test screen calculates them in another way.

**Part 3:** ☐ pass ☐ fail. Notes:

## 4. TalkBack and updating (10 minutes, at home)

First learn how to turn TalkBack off: hold both volume keys for 3 seconds.

- [ ] Start and pause an activity. Turn TalkBack on. Swipe to Stop and double-tap: the question "Activiteit stoppen?" opens.
- [ ] Choose Annuleren: still paused. Open it again and choose Stoppen: the activity is saved.
- [ ] TalkBack reads a clear name for each button and does not announce every second. Turn it off.
- [ ] Install a newer APK over this one, **without uninstalling** (uninstalling deletes all activities). Your activities are still there.

**Part 4:** ☐ pass ☐ fail ☐ no newer APK yet. Notes:

## 5. Closing the app during a recording (15 minutes, a short walk)

- [ ] Start. Swipe Draf away in the recent apps. The notification stays.
- [ ] Walk for 5 minutes, then open Draf. It shows the running activity and the time includes those 5 minutes.
- [ ] Note the time and distance: ____________ Then open the quick panel, tap the list of active apps and press **Stop** at Draf.
- [ ] Wait a minute and open Draf. It is paused and says "Je opname is onderbroken om …".
- [ ] The time and distance are at most a few seconds behind what you noted. The minute in between is not counted.
- [ ] Tap Verder, walk for a minute, pause, hold Stop and share the GPX. All parts are in the test screen.

**Part 5:** ☐ pass ☐ fail. Notes:

## 6. First real test: 30 minutes with the screen off

Wear your Polar watch as the reference. Battery at least 50%. Settings as in part 1.

- [ ] Start both, wait for "GPS goed", lock the phone and put it away. Do not look at it.
- [ ] After 30 minutes, open Draf. It is still recording and shows no interruption notice.
- [ ] Fill in the first row of the table in part 7. It meets all limits.

**Part 6:** ☐ pass ☐ fail. Stop here if it fails: the recording method must be changed first. Notes:

## 7. Limits and results

| Limit for every run | Value |
|---|---|
| Interruptions | none |
| Points (times in the GPX) | at least 98% of one per second, pauses not counted |
| Longest gap in open sky | 10 seconds |
| Minutes covered by the GPX | at most 1 minute less than the time in Draf |
| Distance | within 2% of the reference |
| Battery | 10% per hour or less |

For the points, gaps and minutes covered, give the GPX to the team or run this in the project folder (it stays on your computer):

```powershell
$f = "C:\path\to\draf-file.gpx"
$total = 0
foreach ($s in ([xml](Get-Content -LiteralPath $f -Raw -Encoding UTF8)).gpx.trk.trkseg) {
  $t = @($s.trkpt | ForEach-Object { [DateTimeOffset]::Parse($_.time) })
  if ($t.Count -lt 2) { continue }
  $sec = ($t[-1] - $t[0]).TotalSeconds
  $total += $sec
  $gap = (1..($t.Count - 1) | ForEach-Object { ($t[$_] - $t[$_ - 1]).TotalSeconds } | Measure-Object -Maximum).Maximum
  "{0} points, {1:N1}% of 1 per second, longest gap {2:N1} s" -f $t.Count, (100 * $t.Count / ($sec + 1)), $gap
}
"Minutes covered: {0:N1} ({1:h\:mm\:ss})" -f ($total / 60), [TimeSpan]::FromSeconds([Math]::Floor($total))
```

There is one line for each part between pauses, and one line with the minutes covered by all parts together.

**Always compare the minutes covered with the time that Draf shows for the activity.** The first lines only look from the first to the last point: if GPS stops after 10 minutes of a 30-minute run, they can still say 100%. If the minutes covered are more than 1 minute less than the time in Draf, the run fails, whatever the percentage.

The GPX leaves out points with an accuracy worse than 30 m, so among trees or tall buildings the percentage and the minutes covered can be too low without a fault in the recording. Note it if that applies.

| Run | Date | Time in Draf | Minutes covered | Interrupted? | % points | Longest gap | Draf km | Polar km | Battery start / end | Pass? |
|---|---|---|---|---|---|---|---|---|---|---|
| Part 6 | | | | | | | | | | |
| A1 | | | | | | | | | | |
| A2 | | | | | | | | | | |
| A3 | | | | | | | | | | |
| B | | | | | | | | | | |
| C | | | | | | | | | | |
| D | | | | | | | | | | |
| E | | | | | | | | | | |
| F | | | | | | | | | | |

## 8. Long tests (only after part 6 passes)

| | Do this |
|---|---|
| A | Three 90-minute runs in a row (three outings), screen off, default battery settings |
| B | One 3-hour run, same settings |
| C | 1 hour with battery saver on |
| D | 1 hour while using other apps: music, camera, browser |
| E | 1 hour in airplane mode, with location still on. (Syncing does not exist yet.) |
| F | Swipe Draf away in the recent apps during a recording of at least 30 minutes |

- [ ] A ☐ pass ☐ fail
- [ ] B ☐ pass ☐ fail
- [ ] C ☐ pass ☐ fail
- [ ] D ☐ pass ☐ fail
- [ ] E ☐ pass ☐ fail
- [ ] F ☐ pass ☐ fail

If Draf was interrupted, set its battery use to **Unrestricted** (Onbeperkt), repeat that test once and record both results. Tell the team: passing only with Unrestricted is not a full pass.
