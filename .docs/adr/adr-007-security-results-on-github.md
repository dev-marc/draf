# ADR 007: Results of security checks are on GitHub, not on the website

- **Status:** Accepted
- **Decision date:** 2026-12-25
- **Record date:** 2026-12-25

## Context

[ADR 006](adr-006-security-checks-gate-releases.md) says that the website shows the date and
result of the weekly check, good or bad. The website is for runners. The owner wants to keep
security information off it, because people who are interested can find it on GitHub.

## Decision

- The website shows no results of security checks, also when a serious vulnerability becomes
  known in the version that people can download.
- The results are public on GitHub: the badges in the README, the workflow runs, the SBOM with
  each release and the issue that the weekly check opens.
- For Draf's own code, the public sees whether the check passed. The workflow log also has the
  number of open high and critical findings in shipped code. Details stay private until a release
  fixes them, as in ADR 006.
- GitHub shows workflow logs only to people who are signed in, with any account. Others see
  whether a check passed, and when.
- Publishing the website does not depend on the security checks.

This replaces only what ADR 006 says about the website. Its rules for the checks, stopping a
release, exceptions, the weekly check, private details and wording stay.

## Alternatives

- **Keep the results on the website:** runners see bad news before they download, but the page
  has information that most of them do not need.
- **Show only a warning about a serious vulnerability:** warns runners, but keeps security
  information on the website and publishing dependent on the checks.
- **Link to GitHub's code scanning page:** shows the findings themselves, but only people with
  write access can open it.

## Consequences

- Runners who visit only the website do not learn about a known vulnerability in their version.
- The website can be published when a check fails or cannot run.
- GitHub stops weekly jobs after 60 days without activity. The dates of the workflow runs then
  show that the result is old, instead of a date on the website.

## Sources

- The owner's request and answers of 2026-12-25.
- The code scanning page of this repository, which gave a 404 without signing in on 2026-12-25.
