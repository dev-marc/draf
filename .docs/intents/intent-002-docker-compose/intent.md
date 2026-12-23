# Intent: Run the complete solution with Docker Compose

- **ID:** intent-002
- **Status:** approved
- **Date:** 2026-12-23
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-23

## Problem

Docker Compose currently starts only the API. Developers cannot start the
complete local solution, including the static React web application, with one
command.

## Desired outcome

Add a containerized React web service and run it alongside the Azure Functions
API through `docker compose up`.

## Affected users or systems

- Developers starting Draf locally.
- The React web application and its `/api` requests.
- The local Azure Functions API.

## Constraints and exclusions

- Serve the React production build as static files, not as a Vite development
  server.
- Keep the API available on the existing loopback address and port.
- Do not change application behavior or API endpoints.
- Keep Android build tooling unchanged.

## Open questions

None.
