# Intent: No security information on the website

- **ID:** intent-017
- **Status:** approved
- **Date:** 2026-12-25
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-25
- **Relevant ADRs:** [ADR 007](../../adr/adr-007-security-results-on-github.md) (accepted
  2026-12-25),
  [ADR 006](../../adr/adr-006-security-checks-gate-releases.md),
  [ADR 004](../../adr/adr-004-github-pages-project-site.md)

## Problem

[Intent-014](../intent-014-security-checks/intent.md) added a section "Security checks" to the
website. The owner does not want that information there: the website is for runners, and people
who are interested in security can find it on GitHub. The badges in the README link to that
section, not to GitHub.

## Desired outcome

The website has no results of security checks. The badges lead to the public information about
code scanning and the SBOM on GitHub.

## Affected users and systems

- Visitors of the website and the README, and people who report a security problem.
- The website and how it is published, the README, `SECURITY.md` and the build instructions.

## Decisions

### Website

- The whole section "Security checks" goes: the results, the warning about a known serious
  vulnerability, the links to the SBOM and the report form, and the attestation instructions.
- Privacy, the checksum, the signing fingerprint, the install advice and the footer stay.
- The website says nothing if a serious vulnerability becomes known in the current version.
- Publishing the website no longer runs the security checks or waits for them. Its weekly run
  goes, because that only updated the results.

### GitHub

- The badge "Own code" links to the
  [workflow Own code](https://github.com/dev-marc/draf/actions/workflows/own-code.yml). GitHub's
  code scanning page gives visitors a 404, so it cannot be used.
- The badge "Packages" links to the
  [latest release](https://github.com/dev-marc/draf/releases/latest), which has the SBOM as a file.
- The section "Security checks" in the README also links to the
  [workflow Packages](https://github.com/dev-marc/draf/actions/workflows/packages.yml), which
  shows why that badge is red. It gets the attestation instructions from the website.
- `SECURITY.md` points to the README instead of the website. The private report form stays.

### Dependencies and costs

- None.

## Exclusions

- Changes to what is checked, how often, or what stops a release.
- Changes to the app.

## Mockups

[Mockup of the website](designs/index.html) without the section, with a made-up version, date and
checksum.

## Acceptance criteria

1. The published pages have no section "Security checks", and no scan results, SBOM link, report
   link or attestation instructions. A test checks this.
2. The website matches the mockup. Privacy and Download are unchanged.
3. The website can be published while a security check fails or a release has no SBOM.
4. No file outside `.docs/intents/` links to `draf.run/#security` or says that the website shows
   results.
5. Someone who is not signed in can open both badge links and the link to the workflow Packages.
6. The checks before a release, the weekly check of the packages and the issue it opens still
   work as before.

## Risks

- Runners who visit only the website do not see that their version has a known vulnerability.
- Version 0.3 has no SBOM. The badge "Packages" leads to one from the next release on.

## Open questions

None.
