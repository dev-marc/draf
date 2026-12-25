# Plan: Show the map on the share screen

- **Intent:** [intent-019](intent.md)
- **Date:** 2026-12-25
- **Pull request:** [dev-marc/draf#20](https://github.com/dev-marc/draf/pull/20)
- **Check:** reviewer and tester. It decides when OpenStreetMap is contacted, so it touches privacy.

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/ui/useMapChoice.ts` | New: whether the map is allowed, shared by the activity page and sharing |
| `src/app/src/ui/RouteFrame.tsx` | New: the map with the line on top until it is complete, moved out of `RouteCard.tsx` |
| `src/app/src/ui/RouteMap.tsx` | Draws dashed hidden parts. The route is now a separate source on the map |
| `src/app/src/ui/ShareScreen.tsx` | Text at the top, and the map |
| `src/app/src/ui/ActivityScreen.tsx` | The dialog |
| `src/app/src/locales/` | New text, in English and Dutch |
| `.docs/designs/android-app-v1.md` | When the map is loaded |

## Steps

1. Move the permission and the loading of the map out of `RouteCard.tsx`.
2. Add the dashed parts, the dialog and the new order and text.
3. Test, and have both agents check the work.

## Risks

- **Contacting OpenStreetMap without permission.** The map module is still loaded only after
  permission. A test checks that cancelling loads nothing.
- **Showing a hidden part as shared.** Tests compare the dashed parts and the marks with the chosen
  distance.
- **The map of the activity page changes too.** It uses the same component. The route is now a
  separate source, so that the map does not reload each time the runner chooses a distance. Only a
  phone can show how it looks.

## Differences from the intent

- An activity whose points are all in one place has no line, so there is never a map. The dialog is
  then skipped, like the activity page that does not offer the map either.

## Verification

- `src/app`: `npm run typecheck`, `npm run test:unit`, `npm run test:ui`

## Test result (2026-12-25)

The type check passes, with 312 logic and storage tests and 175 interface tests.

The reviewer approved the first version. The tester rejected it: no test noticed when the parts that are
not shared were drawn as shared. The app itself was right. After one fix to the tests, the tester
approved.

Not tested: the app on a phone. The pull request has the steps.
