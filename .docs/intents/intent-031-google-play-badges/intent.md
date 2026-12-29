# Intent: Badges in the README for the versions in Google Play

- **ID:** intent-031
- **Status:** approved
- **Date:** 2026-12-29
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-29
- **Relevant ADRs:** [ADR 004](../../adr/adr-004-github-pages-project-site.md) and
  [ADR 015](../../adr/adr-015-github-uploads-to-google-play.md)

## Problem

The README on GitHub does not show which version of Draf is in Google Play. You have to look in the Play Console, which others cannot open.

## Desired outcome

The README has a badge with the version in the closed test, and one with the version in production. The pipeline keeps both up to date.

## Affected users and systems

- Everyone who opens the repository on GitHub.
- The README, the workflows that send a version to Google Play, and the workflow that publishes draf.run.
- The app and the visible pages of draf.run do not change.

## Decisions

- **Badges:** "Google Play closed test" and "Google Play production", in English, on a line below the three that are there.
- **Version:** the last one that the pipeline sent successfully. Google can still be reviewing it, so testers may get it a little later.
- **When:** after each successful upload to the closed test and each release to production. If an upload fails or is skipped, the badge keeps the
  version that it had.
- **Production:** says "not yet" until the first release there.
- **Links:** the badge of the closed test goes to the page where invited testers join. The badge of production has no link until Draf is public in
  Google Play. After the first release there, the link is added to the README.
- **Images:** the pipeline makes them and draf.run hosts them. There is no outside service for badges.
- **Access:** nothing new gets the Google key. The checks that a pull request cannot reach Google Play stay.
- **Costs:** none, and no new packages.

## Out of scope

- Whether Google has finished its review. As far as known, Google does not tell the pipeline that.
- A badge for the internal test, or on draf.run.

## Mockups

[readme.html](designs/readme.html). It shows the content and place. GitHub draws the three existing badges itself.

## Acceptance criteria

1. After a release, the badge of the closed test shows its version without anyone doing something.
2. A failed or skipped upload does not change a badge, and a failed badge does not stop or undo a release.
3. Publishing the website for another reason keeps both versions.
4. Production shows "not yet" now, and the version after a release to production.
5. Each badge has its name as text for screen readers. On GitHub that is without the version (changed on 2026-12-29 with the owner's approval:
   the README would otherwise have to change after every release).

GitHub keeps images for a while, so a new version can appear in the README a little later. The real badges can only be checked after the merge.

## Open questions

None.
