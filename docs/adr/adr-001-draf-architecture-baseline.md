# ADR 001: Draf architecture baseline

- **Status:** Accepted baseline, recorded retrospectively
- **Decision date:** 2026-12-23
- **Record date:** 2026-12-23

## Context

Draf is a running application. The owner wants an Android-first recorder and a
web dashboard, initially for personal use but prepared for multiple accounts.
Development should run locally with Docker and be movable to Azure. Polar GPX
files are an important input. The owner approved the
[architecture proposal](../design/architecture-proposal.md), with unanswered
questions retaining their proposed defaults rather than becoming separately
answered decisions.

## Decisions

- Use React Native for the Android recorder and React for the web interface.
  Keep the Draf name and use the existing visual style. The interface is Dutch
  first, with text in translation files so more languages can be added.
- Use a C# serverless backend on Azure Functions and PostgreSQL for persistent
  application data. Keep local Docker development and eventual Azure
  deployment in view. The approved proposal describes the intended upload,
  processing, storage, and identity architecture; it is not evidence that all
  of it has already been implemented.
- Provide a local GPX analysis screen that displays statistics without adding
  the uploaded file to the run-ingestion pipeline.
- For the first Android app, record, pause, stop via a sustained hold, and
  share GPX activities. Distribute an APK directly. Build the APK in a Docker
  container, with the signing key outside Git; keep the application ID
  `nl.draf.app` stable.
- Use OpenStreetMap for the route map. Polar figures are the accepted reference
  for distance and elevation comparisons; the figures still need to be
  supplied.

## Alternatives and consequences

- React Native was chosen over a web-only recorder; reliable background GPS
  must still be verified on the Samsung A56. Native functionality and device
  testing remain necessary.
- A serverless API replaced the earlier proposed container-hosted API to favor
  lower hosting cost and scaling. Azure deployment, cost, hosting details, and
  identity choices require validation; local development is not proof of
  production readiness.
- Direct APK installation avoids an app-store release for now. Maintaining
  the same signing key is essential for updates that preserve local runs.
- The [Android build contract](../design/android-app-v1.md) contains additional
  implementation choices and limitations. Its team proposals are not
  automatically separate owner decisions.

## Scope and open questions

The existing application includes the GPX analysis screen and Android
recorder; the larger ingestion and multi-account architecture remains a
proposal and must not be assumed complete. Recording with the screen off and
after removal from recents remains unproven until the
[device checklist](../testing/android-a56-checklist.md) is performed. The
proposal's unanswered questions, including deployment and identity details,
remain open under their stated defaults.

## Sources

- [Architecture proposal](../design/architecture-proposal.md)
- [Android app v1 build contract](../design/android-app-v1.md)
- [Android build and signing](../../docker/android-build/README.md)
- Historical owner decisions and their attribution, before workflow removal:
  `git show af040038d97027473f94db497f89c25957f07bb1:.squad/decisions.md`.
