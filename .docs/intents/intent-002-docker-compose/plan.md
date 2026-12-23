# Plan: Run the complete solution with Docker Compose

- **Status:** approved
- **Date:** 2026-12-23
- **Approved by:** User
- **Approval date:** 2026-12-23
- **Preceding:** [spec.md](spec.md)

## Affected components

- `docker-compose.yml` and the existing API `Dockerfile`.
- A web Dockerfile, Nginx configuration, and Docker build-context exclusions.
- Web documentation for starting and stopping the local stack.

## Implementation

1. Correct the API Dockerfile's project path for the existing
   `src/functions/` layout.
2. Add a multi-stage web image that installs the locked dependencies, builds
   the Vite application, and serves the resulting static files with Nginx.
   Exclude local dependencies, build output, secrets, and GPX files from its
   build context.
3. Configure Nginx to serve the SPA and forward `/api` requests, including
   their path and query string, to the Compose API service. Avoid Nginx's
   default 1 MB upload limit so the API retains control of its existing
   20 MiB limit and error responses.
4. Add the web service to Compose, bound to `127.0.0.1:5173`, while retaining
   the API's existing `127.0.0.1:7071` binding.
5. Document the startup command, local URL, and shutdown command.

## Verification

- Validate the Compose configuration and build both images.
- Start an isolated test stack on available loopback ports; verify the web
  root, SPA fallback, and proxy using a synthetic GPX fixture. Check API error
  forwarding and the 20 MiB upload boundary.
- Run the existing web tests and production build.
- Stop and remove only resources created for the isolated test stack.
- Review the resulting changes against the approved spec.

## Risks and alternatives

- Compose startup ordering does not guarantee that the Functions host is ready;
  verify the proxy after the API is ready and avoid treating transient startup
  responses as successful API checks.
- A Vite development server would avoid a static server but would not meet the
  approved production-build requirement.
- The Android application runs on a device and is outside this local web/API
  stack.

## Review results

- Compose configuration validated and both images built successfully.
- An isolated stack served the web root and SPA fallback; a synthetic GPX
  upload returned matching results through the proxy and directly from the API.
- Proxy checks passed for an unsupported content type, a 20 MiB upload, and
  the API's 20 MiB + 1 byte rejection.
- The web suite passed (18 tests), and the production build succeeded with
  Vite's large-chunk warning.
- The isolated stack, its network, and its images were removed after testing.
