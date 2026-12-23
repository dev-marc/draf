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

### 2026-12-23: Owner answers to the architecture proposal
**By:** Marc M. (owner)
**What:**
- The whole backend is serverless, to minimize hosting costs and to scale. Multiple Azure Functions can live in one project. This replaces the proposed API on Container Apps.
- Only the owner uses Draf at first, but it is prepared for multiple accounts.
- The Android app is installed directly as an APK for now.
- The GPX files come from Polar.
- The owner has a design ready for the front-ends. It is not yet shared with the team.
- The tracking app technology is NOT decided: the owner asked about native technologies or a cross-platform framework such as React Native.
**Why:** Owner's answers. The proposal as a whole is not yet approved.

### 2026-12-23: Tracking app technology, test phone, design and GPX test screen
**By:** Marc M. (owner)
**What:**
- The Android tracking app is built with React Native. This replaces the proposed Capacitor.
- The test phone is a Samsung A56.
- The front-end design is `docs/design/style-guide.html`. It is written for "Run Club Zundert" with Dutch interface copy; how that relates to the name Draf is not yet confirmed.
- A testing screen is needed where a GPX file can be uploaded and its stats viewed. It can be used outside the ingress of runs.
**Why:** Owner's answers and requirements. The architecture proposal as a whole is not yet approved.

### 2026-12-23: Name and interface language
**By:** Marc M. (owner)
**What:**
- The app keeps the name Draf. The style guide supplies the look (colours, type, components), not the Run Club Zundert name.
- The front-end is in Dutch. Other languages are added later, so interface text must not be hard-coded.
**Why:** Owner's answers.

### 2026-12-23: Architecture proposal approved
**By:** Marc M. (owner)
**What:** `docs/design/architecture-proposal.md` is approved. The first thing to build is the GPX test screen, running locally. Open questions still listed there keep their proposed defaults until the owner answers them.
**Why:** Owner approval.

### 2026-12-23: Logo colour and route map
**By:** Marc M. (owner)
**What:**
- The logo uses the green header style of the style guide (read as: the DRAF wordmark in lime; awaiting the owner's confirmation on screen).
- The route is plotted on an OpenStreetMap map. This answers open question 12 on the map provider for now.
**Why:** Owner's request after trying the GPX test screen.
