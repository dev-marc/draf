# Spec: Run the complete solution with Docker Compose

- **Status:** approved
- **Date:** 2026-12-23
- **Approved by:** User
- **Approval date:** 2026-12-23
- **Preceding:** [intent.md](intent.md)

## Scope

Add a Docker image and Compose service for the React web application. The
multi-stage image builds the Vite application and serves `dist/` with Nginx.
The web container proxies `/api` requests to the API container.

## Observable requirements

- `docker compose up --build` starts both `api` and `web`.
- The web UI is reachable on `127.0.0.1:5173`.
- `/api` on the web origin is proxied to the API service.
- The API remains reachable on `127.0.0.1:7071`.
- Static routes load the React application and missing SPA routes fall back to
  `index.html`.

## Acceptance criteria

- Compose configuration validates.
- Both container images build successfully.
- The web root returns HTTP 200 through the web container.
- The web-origin `/api/v1/analyze` route reaches the API container.
- Existing web tests and build pass.

## Design and data impact

This adds container configuration and a reverse proxy. It does not add storage
or change API contracts.

## Security and privacy

Services remain bound to loopback for local use. API and web containers do not
expose additional host ports.

## Unresolved concerns

None.
