# Squad Decisions

## Active Decisions

No decisions recorded yet.

## Governance

- All meaningful changes require team consensus
- Document architectural decisions here
- Keep history focused on work, decisions focused on direction

### 2026-12-23: Project brief for Draf
**By:** Marc M. (owner)
**What:**
- Draf is a run tracking app. The name is South African for "run" and, in the Brabant dialect (Netherlands), means going all the way.
- Web front-end in React for statistics and dashboards.
- A run tracking app, separate from the web front-end. Android comes first. Web technologies are an option only if they can keep tracking GPS reliably over a long run (to be verified).
- Backend API in C#, with a PostgreSQL database.
- Runs locally in Docker and must be movable to Azure.
- Data processing, meaning the ingress of incoming runs, uses a serverless architecture.
- The owner has plenty of GPX files to test with.
**Why:** The owner's starting requirements. All members design and build against these.
