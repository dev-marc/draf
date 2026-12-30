# ADR 022: A separate watch app in Kotlin that hands its activities to the phone

- **Status:** Accepted
- **Decision date:** 2026-12-30
- **Record date:** 2026-12-30

## Context

The Project Website lists recording with a watch, without a phone, as a plan. The owner has a Galaxy Watch 7, which runs Wear OS. The phone app
is made with React Native and Expo. No official support for Wear OS was found in either.

[ADR 003](adr-003-phone-first-storage.md) says that the phone keeps the original of every activity, and that nothing goes online until the
runner turns it on. Google's connection between a watch and a phone, the Data Layer, prefers Bluetooth. Without Bluetooth, it can use servers
of Google by itself. Google says that all data that goes through its cloud is end-to-end encrypted, and advises to assume that data may use
its servers at some point.

## Decision

### The watch app

- The watch gets its own app, written in Kotlin with Compose for Wear OS. It is in `src/watch/`. The phone app stays in React Native.
- It has the same package name and signing key as the phone app, because the Data Layer requires both. This also holds for the test app "Draf PR".
- It supports Wear OS 5 and later.
- It records by itself with the GPS of the watch, in a foreground service. Each position is stored in SQLite before it counts.
- It uses the recording rules of the phone app. Both apps are tested with the same files of input and expected results.

### Who keeps the activity

- During a recording, and until the phone has it, the watch has the only copy.
- The phone stores the activity with the ID from the watch, and then confirms it. Only after that does the watch delete its copy. Receiving the
  same activity again adds nothing.
- From then on, the phone has the original. It does the analysis, and its figures count.

### The connection and Google

- The connection is off until the runner turns it on in Draf on the phone. Until then, Draf sends no activities through the Data Layer.
- Before turning it on, the runner reads that activities can go through servers of Google, that **this only happens with a connected Wear OS
  watch**, and that **Google says that they are then end-to-end encrypted**. The privacy statement says the same.
- Draf sends an activity only when the phone is reported as nearby. Otherwise it waits on the watch.
- Draf names Google as the source of the statement about encryption. Draf cannot check it, and does not present it as its own promise.

## Alternatives

- **React Native on the watch:** one language, but not made for round screens, the always-on screen or a watch battery, and without official support.
- **An own Bluetooth connection:** never uses a server, but needs another permission on both devices, and Draf would have to build pairing, security
  and resuming itself.
- **Own encryption on top of the Data Layer:** Draf would no longer depend on Google's encryption. The two devices would first have to exchange a
  key safely, which needs an extra step for the runner. It can be added later.
- **Through the Cloud API of Draf:** would need internet and a server for something between two devices of one person.
- **The recording service of Health Services:** made for exercise and heart rate. Draf needs every position with its accuracy, for its own rules. It
  can be considered again when heart rate is added.

## Consequences

- Draf has a second language, a second build and a second set of packages. The watch app needs its own SBOM, and the checks of
  [ADR 006](adr-006-security-checks-gate-releases.md) also cover it.
- A change in the recording rules must be made twice. The shared test files show when they differ.
- An activity that is not on the phone yet is lost when the watch is lost or reset, or the watch app is uninstalled.
- "Nearby" is what Google reports. It lowers the chance that data uses a server, but does not guarantee that it never does.
- The connection needs Google Play services on both devices, and does not work with an iPhone.
- "Nothing goes online until you choose it" stays true, because the runner turns the connection on.

## To check before relying on it

- That the GPS of the Galaxy Watch 7 gives about one position per second for a whole run, with the screen off, and what that costs in battery.
- How Google Play and GitHub Releases offer the watch app next to the phone app. This is settled before step 3 of
  [intent 048](../intents/intent-048-wear-os/intent.md).

## Supersession

This ADR adds to ADR 003: for an activity from the watch, the watch has the original until the phone confirms it. The rest of ADR 003 stays.

## Sources

- The owner's answers in the interview of 2026-12-30.
- [Overview of the Data Layer API](https://developer.android.com/training/wearables/data/overview), for the servers of Google, the encryption, the package
  name and the signature. Read on 2026-12-30.
- [Choose a client type](https://developer.android.com/training/wearables/data/client-types). Read on 2026-12-30.
- [Record an exercise with ExerciseClient](https://developer.android.com/health-and-fitness/health-services/active-data).
- [react-native-wear-connectivity](https://github.com/fabonreact/react-native-wear-connectivity), which says that React Native does not officially
  support Wear OS.
