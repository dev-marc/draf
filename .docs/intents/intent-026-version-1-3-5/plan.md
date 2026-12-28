# Plan: Version 1.3.5

Builds [intent-026](intent.md).

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/activityType.ts`, `activityIcons.ts` | Two types, and per type the slowest speed, split length and distance of the pace |
| `src/app/src/core/analysis/` | Uses those rules instead of fixed values |
| `src/app/src/core/live.ts`, `recorder.ts` | Current pace, position, direction and the line on the map, from the fixes. Not stored |
| `src/app/src/data/sqlRunStore.ts` | Two new numbers for a type. No change of the schema |
| `src/app/src/ui/` | The recording screen with the live map, the type picker, min/100 m in the figures, chart and splits |
| `src/app/src/platform/screen.ts` | Keeps the screen on, with `expo-keep-awake` |
| `src/web/` | The page of a shared link knows the new types |
| `scripts/version.mjs` | `LOWEST` makes the next release 1.3.5 |
| `src/site/`, `README.md`, app design | Types and the live map |

## Steps

1. Add the types and their rules, and make the analysis use them.
2. Add the live data to the recorder, then the recording screen.
3. Change the page of shared links, the release script, the website and the documentation.
4. Add tests.

## Risks

- **Existing activities:** the rules of the five types keep their values, and the existing tests of the analysis stay as they were.
- **Recording:** `live` only reads what the recorder already decided. It cannot change the distance or what is stored.
- **Long activities:** the line is in parts, so that adding a point and drawing do not get slower. A test recovers a day of recording.
- **Privacy:** the map is loaded only with the switch on. Tests check that nothing is loaded without it.
- **Battery:** the camera does not animate, and nothing is drawn while the app is not visible. Only a phone can show the real usage.
- **Slow swimming:** with a lower limit, drifting can count as swimming. The owner accepted this.

## Check

By `reviewer` and `tester`, because this is a new feature that touches recording and the map.
