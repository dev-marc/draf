# ADR 004: GitHub Pages for the project website

- **Status:** Accepted; building and signing on the owner's PC is superseded by
  [ADR 005](adr-005-build-and-sign-in-github-actions.md)
- **Decision date:** 2026-12-24
- **Record date:** 2026-12-24

## Context

Draf needs a public page that explains the app and links to its downloads. It is static:
it has no sign-in and handles no runs or other user data.

[ADR 003](adr-003-phone-first-storage.md) says that Azure Static Web Apps serves "the
website". That was decided for the online features: shared run pages and the private
dashboard. None of that has been built, and no Azure hosting has been set up for it.

## Decision

- GitHub Pages hosts the project website at `https://dev-marc.github.io/draf/`, and
  nothing else.
- GitHub Actions publishes it from `main`.
- APK files are published as GitHub Releases. The owner builds and signs them on their own
  PC, so the signing key is never stored at GitHub.
- Azure Static Web Apps stays the plan for shared run pages and the dashboard.

**Update 2026-12-25:** the owner moved the website to its own domain, `https://draf.run/`.
GitHub Pages still hosts it. The address above and `www.draf.run` redirect to it. Use the new
address everywhere. The domain is set in the repository's Pages settings and in its DNS.

## Alternatives

- **Azure Static Web Apps for everything:** one host, but needs Azure to be set up before
  any online feature exists.
- **Building and signing the APK in GitHub Actions:** easier releases, but the signing key
  would have to be stored at GitHub.
- **APK files in the repository:** adds about 23 MB to the Git history per version.

## Consequences

- Hosting and downloads are free for this public repository.
- The project website stays separate from pages that will later handle encrypted runs.
- GitHub logs the IP addresses of visitors. The website says so.
- There will be two web hosts once the online features are built.
- Each release needs manual steps from the owner.

## Supersession

This ADR narrows one sentence of ADR 003: "Azure Static Web Apps serves
the website" now covers only shared run pages and the dashboard.

## Sources

- The owner's answers in the interview of 2026-12-24.
- [What is GitHub Pages?](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages),
  including the logging of IP addresses.
