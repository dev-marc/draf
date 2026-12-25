# ADR 006: Security checks can stop a release, and their results are public

- **Status:** Accepted; showing the results on the website is superseded by
  [ADR 007](adr-007-security-results-on-github.md)
- **Decision date:** 2026-12-25
- **Record date:** 2026-12-25

## Context

Draf calls itself privacy-first, but shows no evidence about the security of its code or of
the packages it uses. [ADR 005](adr-005-build-and-sign-in-github-actions.md) makes every
merge that changes the app a release, so nothing stands between a known vulnerability and
runners. A vulnerability can also become known after a release, when the app itself has not
changed.

## Decision

- **Tools:** CodeQL checks Draf's own code. OSV-Scanner checks packages from others.
- **SBOM:** every release has a list of the packages in the app (an SBOM, in CycloneDX
  format): the npm production packages and the Android libraries. GitHub signs a statement
  (attestation) that its build made the APK, and one that links the SBOM to it.
- **Stopping a release:** a high or critical finding in shipped code stops it. Shipped code
  is the app's own source without tests, and every package in the SBOM. A finding without a
  severity counts as high. Other findings are only reported.
- **No result, no release:** if a check cannot run, the release waits.
- **Exceptions** need a reason and an end date at most 90 days away. After that date the
  finding stops releases again. Exceptions for packages are in a public file. Those for
  Draf's own code are in GitHub's private alert.
- **Weekly check:** the SBOM of the version that people can download is checked again every
  week. The website shows the date and result, good or bad.
- **What is public:** everything about packages, because those vulnerabilities are already
  public. For Draf's own code, only the date and the number of open high and critical
  findings, until a release fixes them.
- **Wording:** no text or badge calls Draf "secure" or "safe". It says what was checked, when
  and with what result.

## Alternatives

- **Only report, never stop a release:** simpler, but a public result then has no
  consequences.
- **Stop on every finding:** test and build tools have findings that never reach a phone.
  They would hold up fixes that runners need.
- **Only the result from release day:** simpler, but it can keep showing a good result after
  a serious vulnerability becomes known.
- **Publishing details of findings in own code:** more open, but tells attackers where to look
  before runners can update.
- **A paid or external scanning service:** adds an account, and possibly costs, for little
  extra at this size.

## Consequences

- A new vulnerability in a package can stop an unrelated release, also an urgent one. The
  owner then updates the package or writes an exception.
- Some npm production packages are used only while building and are not in the APK. They are
  in the SBOM anyway, so they can stop a release and may need an exception.
- The website can show bad news about the current version.
- The SBOM lists packages, not the C and C++ code that is copied inside them. A vulnerability
  there is found only if it is reported for the package itself.
- These checks find known problems and common mistakes. They do not prove that Draf has none.
- CodeQL dismissals have no end date of their own, and OSV-Scanner documents no way to fail
  only above a severity. A small script in this repository applies those rules and needs tests.
- GitHub stops weekly jobs in a public repository after 60 days without activity. The date on
  the website then shows that the result is old.
- Checking stays free as long as the repository is public.

## Sources

- The owner's answers in the interview of 2026-12-25.
- [OSV-Scanner configuration](https://google.github.io/osv-scanner/configuration/), for
  exceptions with a reason and end date.
- [OSV-Scanner usage](https://google.github.io/osv-scanner/usage/).
- [GitHub artifact attestations](https://docs.github.com/en/actions/security-for-github-actions/using-artifact-attestations/using-artifact-attestations-to-establish-provenance-for-builds).
- [GitHub code scanning API](https://docs.github.com/en/rest/code-scanning/code-scanning), for
  what a dismissed alert records.
- [Scheduled workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule),
  including the 60-day limit.
- [CycloneDX for npm](https://github.com/CycloneDX/cyclonedx-node-npm) and
  [for Gradle](https://github.com/CycloneDX/cyclonedx-gradle-plugin).
