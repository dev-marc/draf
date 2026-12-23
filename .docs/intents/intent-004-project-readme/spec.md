# Spec: Write a short project README

- **Status:** approved
- **Date:** 2026-12-23
- **Approved by:** @avans-marc
- **Approval date:** 2026-12-23
- **Preceding:** [intent.md](intent.md)

## Scope

Add a concise root `README.md` for the Draf repository. The document will
summarize the project's purpose, architecture, local startup path, Android
entry point, and links to component documentation.

## Observable requirements

- The README identifies Draf as a running-activity application with a React
  Native Android recorder, React web interface, and .NET API/processing
  components.
- It states that Android runs are stored locally and shared as GPX.
- It includes the Docker Compose command for the local web and API stack.
- It links to the existing Android, web, and Docker Android build guides.
- It does not imply that proposed Azure, database, identity, or run-ingestion
  features are already fully implemented.

## Acceptance criteria

- A root `README.md` exists.
- A new developer can find the purpose of the project and the primary local
  startup command.
- Existing relative documentation links resolve.
- The change is limited to the README and its workflow artifacts.

## Design and data impact

Documentation only. No application code or configuration changes.

## Security and privacy

The README must not contain secrets, credentials, real GPX files, or personal
location data. It will retain the loopback-only guidance for local Compose
services.

## Unresolved concerns

None.
