# Plan: Share a run with a link

- **Intent:** [intent-018](intent.md)
- **Date:** 2026-12-25
- **Pull request:** [dev-marc/draf#17](https://github.com/dev-marc/draf/pull/17)
- **Check:** reviewer and tester. It is a new feature that puts location data online.

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/sharing/` | New: trimming, the shared data, the link, and sharing and removing |
| `src/app/src/data/sqlRunStore.ts` | Schema version 4: links and the random extra of each run |
| `src/app/src/platform/sharing.ts` | New: encryption with `expo-crypto`, requests, share menu and clipboard |
| `src/app/src/ui/` | Share screen, link on the activity page, icon in the list, extra line when deleting |
| `src/web/share/` | New: the page of a shared run and the privacy page |
| `src/functions/` | The API and its tests |
| `infra/`, `.github/workflows/share.yml` | Azure template, guide, and testing and publishing |
| `scripts/` | A check of the real server, and the list of packages for the security check |
| `docker-compose.yml` | The page, the API and a storage emulator on this computer |
| README, website, designs, ADR 003 | Mention sharing |

## Steps

1. Check .NET 10 on the free plan.
2. Build the API, with tests against the storage emulator.
3. Build trimming, encryption and the app screens, with tests.
4. Build the two pages, with tests.
5. Write the template, the guide and the workflow.
6. Test the app's data, the API and the page together, and compare with the mockups.
7. Have both agents check the work.

## Risks

- **Showing where someone lives.** Tests compare every uploaded coordinate with the start and finish,
  and check the exact list of uploaded fields.
- **A run that stays online while the runner cannot see it.** The app stores the delete code before
  uploading, and counts the 7 days on the clock of the phone. Tests cover lost answers, late uploads, an
  app that is closed halfway and a wrong clock.
- **Azure refuses the API.** Microsoft lists .NET 10 for the free plan, but publishing a .NET API
  [sometimes fails](https://github.com/Azure/static-web-apps/issues/1820) and works minutes later.
  The workflow tries three times, and the version that is online stays.
- **The limit per address.** Azure does not document which address it passes on. It is a setting, and
  the guide has a check. The limit per day does not depend on it.
- **An app without a server.** Merging releases the app at once. The guide says to set up Azure
  first. Without it, the app says that sharing does not work.

## Differences from the intent

- A pull request is also published to a second, free Static Web App, once its secret exists. That is the
  only way to test the API on the free plan before merging. It is a separate one because Azure copies
  settings, with the storage key, to temporary environments. The workflow fails if a trial has storage.
- `global.json` is new: .NET 10 needs it for `dotnet test`.

## Verification

- `src/app`: `npm run typecheck`, `npm run test:unit`, `npm run test:ui`
- `src/web`: `npm run typecheck`, `npm test`, `npm run build`, `npm run build:share`
- Repository root: `dotnet test Draf.slnx` with the storage emulator (see
  [`src/functions/README.md`](../../../src/functions/README.md)), `node --test scripts/*.test.mjs`
- Everything together: `docker compose --profile share up --build`, then
  `node scripts/check-share.mjs http://127.0.0.1:5174`
- The template with `az bicep build` and `az bicep lint`, and the workflow with actionlint

## Test result (2026-12-25)

All type checks and builds pass, with 312 logic and storage tests and 164 interface tests for the app,
110 tests for the web pages, 27 for the API and 36 for the scripts. The page, the API and a storage
emulator also work together in containers. The template compiles, and 128 packages have no known
vulnerabilities.

The reviewer and the tester rejected the first version. A trial of a pull request could have reached
the real storage, a wrong phone clock could hide a link that was online, and six behaviours had no test
that noticed a break. After one fix round both approved.

Not tested: anything in real Azure, including .NET 10 on the free plan and the guide, and the app on a
phone. The pull request has the steps.
