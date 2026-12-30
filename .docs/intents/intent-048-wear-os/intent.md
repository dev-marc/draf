# Intent: Draf on a Wear OS watch, in version 2.0.0

- **ID:** intent-048
- **Status:** approved
- **Date:** 2026-12-30
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-30
- **Relevant ADRs:** [ADR 022](../../adr/adr-022-watch-app-in-kotlin.md) (new),
  [ADR 003](../../adr/adr-003-phone-first-storage.md), [ADR 006](../../adr/adr-006-security-checks-gate-releases.md),
  [ADR 016](../../adr/adr-016-one-branch-per-version.md)
- **Mockups:** [watch and phone](designs/watch.html)

## Problem

To record an activity with Draf, the runner has to carry a phone. The Project Website lists recording with a watch as a plan.

## Desired outcome

The runner records an activity with only a watch. Afterwards it is in Draf on the phone, like any other activity.

## Affected users and systems

- Runners with an Android phone and a watch with Wear OS 5 or later. Tested only on the owner's Galaxy Watch 7.
- A new watch app, the phone app, the build and publishing workflows, the security checks, the Project Website and the privacy statement.

## Steps

Each step has its own branch and pull request to `v2.0.0/main`. Nothing is published until that branch is merged to `main`.

1. **Recording:** the watch app records and keeps activities. The owner tests it on a real run. The phone app does not change.
2. **Connection:** turning it on, the explanation about Google, and handing activities to the phone.
3. **Publishing:** Google Play, GitHub Releases, the Project Website and the privacy statement.

Step 2 starts only after step 1 has recorded a real run properly.

## Decisions

### Recording

- **On its own:** the watch uses its own GPS and needs no phone.
- **Types:** all types except swimming. The watch remembers the last choice. The first one is road running.
- **Ready:** GPS starts searching when the app opens. Start also works without GPS yet, as on the phone.
- **Figures:** distance is the largest figure, in lime, for every type. Below it, smaller and in white, are time and current pace. Cycling, mountain
  biking and other show km/h instead of a pace. Distance is also the largest figure when paused, interrupted and saved.
- **Wrist down:** a black screen with distance and whole minutes, without seconds.
- **Pause and stop:** Pause, then Resume or Stop. Stop is held for 2 seconds, as on the phone. For a screen reader, Stop asks for a confirmation instead.
- **Interrupted:** after a crash or an empty battery, everything up to then is kept. The runner chooses Resume or Stop.
- **Storage full:** the watch says that saving fails, and tries again, as the phone does.
- **Language:** English or Dutch, following the watch. Any other language gives English.
- **Permissions:** precise location and notifications. Without precise location the watch explains what is needed and does not start.

### Connection with the phone

- **Off at first:** the runner turns it on in Settings, Watch, in Draf on the phone.
- **Explanation:** shown on that page before turning it on, and not behind a link:

  | English | Dutch |
  |---|---|
  | **This only applies if you connect a Wear OS watch.** | **Dit geldt alleen als je een Wear OS-horloge koppelt.** |
  | Your activities go from your watch to your phone through Google's connection. Usually that is Bluetooth, but they can also go through Google's servers. | Je activiteiten gaan via de koppeling van Google van je horloge naar je telefoon. Meestal is dat bluetooth, maar het kan ook via servers van Google. |
  | Google says that they are then end-to-end encrypted. | Google zegt dat ze dan end-to-end versleuteld zijn. |
  | Without a connected watch, this does not happen. | Zonder gekoppeld horloge gebeurt dit niet. |

- **Privacy statement:** a separate part "Wear OS watch" with the same four points. "In short" keeps saying that nothing goes online until the runner
  chooses it.
- **Sending:** by itself, when the phone is nearby. Until the phone confirms, the activity stays on the watch, which shows how many are waiting.
- **On the phone:** a normal activity with the name from Draf and without gear. The runner adds gear, labels and a name there. It is in the
  statistics, exports and cloud backup like any other.
- **Turning it off:** nothing is sent any more. Activities that wait stay on the watch, and activities on the phone stay there.
- **No mark:** the phone does not store or show that an activity came from a watch.

### Technology and costs

- **New packages:** for the watch, Kotlin, Compose for Wear OS, AndroidX libraries for the service and the ongoing activity, and Google's
  `play-services-wearable`. The phone app also gets `play-services-wearable`, through an own Expo module. No other packages without asking.
- **Building:** in the existing Docker image and in GitHub Actions. The owner installs test versions on the watch over Wi-Fi.
- **Costs:** none.

## Out of scope

- Heart rate. It comes in a later version, with its own ADR.
- Swimming, a map, history and statistics on the watch, tiles and complications, automatic pause, and starting the watch from the phone.
- Garmin, and watches with an iPhone.

## Acceptance criteria

### Step 1

- [ ] Without a phone nearby, the watch records an activity from Start to Stop and shows it as saved.
- [ ] With the same positions, the watch and the phone calculate the same time and distance. The shared test files prove this.
- [ ] On a real run of at least 30 minutes with the wrist down, the recording is never stopped, has at least 98% of one position per second, and has no
  gap of more than 10 seconds in open sky.
- [ ] The distance of that run differs at most 2% from the reference that the owner chooses. The battery use per hour is written down.
- [ ] Killing the app during a recording loses no stored position. Opening it again offers Resume and Stop.
- [ ] Stop needs 2 seconds. Letting go earlier changes nothing.
- [ ] Every type except swimming can be chosen, and the choice is remembered.
- [ ] For every type, distance is the largest figure and the only one in lime while recording. It fits up to 999.99 km.
- [ ] All texts fit on the round screen of 40 and 44 mm, in both languages, also with the largest text size of the watch.
- [ ] The app sends nothing: it has no internet permission and does not use the Data Layer yet.

### Step 2

- [ ] On a new install and after an update, the connection is off, and no activity leaves the watch.
- [ ] The page for turning it on shows all four points about Google, in both languages, without scrolling past the switch.
- [ ] An activity that was recorded without the phone arrives by itself when the phone is nearby again.
- [ ] Losing the connection halfway, or restarting either device, loses no activity and adds none twice.
- [ ] The watch deletes an activity only after the phone confirmed that it is stored.
- [ ] An activity that was deleted on the phone does not come back from the watch.

### Step 3

- [ ] The privacy statement has the part about Wear OS, in both languages, before anyone can install the watch app.
- [ ] The security checks and the SBOM cover the watch app.
- [ ] Merging `v2.0.0/main` publishes the watch app and the phone app with the same version.

## Open questions

- How runners without Google Play install the watch app. This does not hold up steps 1 and 2; the owner decides before step 3.
