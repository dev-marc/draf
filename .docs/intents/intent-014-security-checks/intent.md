# Intent: Public security checks

- **ID:** intent-014 (013 is used by the install page on another branch)
- **Status:** approved
- **Date:** 2026-12-25
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-25
- **Relevant ADRs:** [ADR 006](../../adr/adr-006-security-checks-gate-releases.md) (accepted
  2026-12-25),
  [ADR 004](../../adr/adr-004-github-pages-project-site.md),
  [ADR 005](../../adr/adr-005-build-and-sign-in-github-actions.md)

## Problem

Draf says it is privacy-first, but visitors cannot see whether anyone checks its security.
The code and packages are not scanned, there is no list of what is in the app (an SBOM), and
there is no private way to report a problem. On 2026-12-25, `npm audit` reported 8 vulnerable
npm production packages in the app: 2 high and 6 moderate.

The website also does not say that OpenStreetMap sees the runner's IP address and the area
they view after they allow the map. The app does say this.

## Desired outcome

Visitors can see what was checked, when and with what result, and can verify it themselves. A
known serious vulnerability does not reach runners unnoticed, and people can report problems
privately.

## Affected users and systems

- Visitors of the website and the README, runners, and people who report a problem.
- The owner, who handles findings and exceptions.
- GitHub Actions, the Android build, releases, the website, the README and repository settings.

## Decisions

### Checks and releases

- The rules in ADR 006 apply: what stops a release, exceptions, the weekly check and what is
  public.
- The checks run on pull requests, right before a release, and weekly.
- Each release also holds its SBOM. The APK and SBOM get a GitHub attestation.
- The weekly check opens one GitHub issue if a package in the released version has a new high
  or critical vulnerability. For Draf's own code the issue gives no details.
- Dependabot alerts are on. Dependabot opens no pull requests, because Expo packages must be
  updated together.
- The high findings of 2026-12-25 are fixed or get an exception in this change. The owner
  approves each exception in the pull request.

### README

- Two badges, one for Draf's own code and one for its packages. They come from GitHub itself,
  not from a badge service. A badge is red if a finding stops releases, or if the check failed.
- The badges link to the results on the website.

### Website

- A section "Security checks" between Privacy and Download, with the results for the current
  version. It has no menu item, so the menu still fits on small phones.
- The page is filled in when it is published. It still has no scripts and loads nothing from
  other hosts.
- If a check fails to run, the published page stays as it is, with its old date.
- Privacy explains the map and OpenStreetMap. The README does too.

### Reporting a problem

- `SECURITY.md` points to GitHub's private report form. There is no public email address.
- The owner fixes serious problems as well as possible, without a deadline or reward. Only the
  latest version gets fixes. Reporters are asked not to send real GPX files or routes.

### Repository settings

- The owner approves these before they are switched on: dependency graph, Dependabot alerts
  and private vulnerability reporting.

### Dependencies and costs

- New in the build only: CodeQL, OSV-Scanner, the CycloneDX tools for npm and Gradle, and
  GitHub's attestation action. All are pinned to a version or commit.
- Nothing is added to the app itself. There are no costs while the repository is public.

## Exclusions

- A MobSF scan of the APK, a network test in an emulator, and OpenSSF Scorecard. These are for
  a later change.
- DAST: there is no online API to test yet.
- An external audit or penetration test, and any claim that Draf is secure.
- Changes to the app's screens.

## Mockups

[Mockup of the website sections and README badges](designs/security-checks.html), with made-up
versions, numbers and findings.

## Acceptance criteria

1. Tests show that a high or critical finding in shipped code stops a release, and that a
   moderate one, or one in a test package, does not. A finding without a severity does.
2. Tests show that a valid exception lets a release through, and that one that is expired, has
   no reason or lasts longer than 90 days does not.
3. If a check gives no result, there is no release and the website does not change.
4. A release has an SBOM with both npm packages and Android libraries, and
   `gh attestation verify` accepts its APK.
5. The weekly check uses the SBOM of the latest release, not the code on `main`. The website
   shows the new date and result.
6. A new serious vulnerability gives a warning on the website and one issue, not a new issue
   every week.
7. No public page, issue, log or file made by this change shows details of an open finding in
   Draf's own code.
8. The website matches the mockup, has no scripts, loads nothing from other hosts, and does not
   scroll sideways from 320 pixels wide.
9. The website and README explain what OpenStreetMap can see.
10. Someone without write access can open the private report form.
11. No text or badge says that Draf is secure or safe.
12. The signing key is still unavailable while packages from others run.

## Risks

- **Website conflicts:** the install page (intent-013) changes the same files and is not merged
  yet. Whichever is merged second must be adapted.
- **SBOM as input:** the OSV-Scanner pages consulted do not list SBOM files as input. The build
  first tests this. Otherwise the script asks the OSV database about each package in the SBOM.
- Releases, attestations and the weekly job can only be fully tested after merging.
- The release from before this change has no SBOM. Merging this change makes a new release that
  has one.

## Open questions

None.
