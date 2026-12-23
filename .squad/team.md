# Squad Team

> draf

## Coordinator

| Name | Role | Notes |
|------|------|-------|
| Squad | Coordinator | Routes work, enforces handoffs and reviewer gates. |

## Members

| Name | Role | Charter | Status |
|------|------|---------|--------|
| Frontend-Developer | Front-end Developer (React) | `.squad/agents/frontend-developer/charter.md` | ✅ Active |
| Backend-Developer | Back-end Developer (C#) | `.squad/agents/backend-developer/charter.md` | ✅ Active |
| Cloud-Architect | Cloud Architect (Azure) | `.squad/agents/cloud-architect/charter.md` | ✅ Active |
| Security-Specialist | Security Specialist | `.squad/agents/security-specialist/charter.md` | ✅ Active |
| Lead | Lead / Architect | `.squad/agents/lead/charter.md` | ✅ Active |
| Tester | Test Engineer | `.squad/agents/tester/charter.md` | ✅ Active |

## Built-in Support Agents

| Name | Role | Charter | Status |
|------|------|---------|--------|
| Scribe | Decision Merger | `.squad/agents/scribe/charter.md` | 📋 Silent |
| Ralph | Work Monitor | `.squad/agents/ralph/charter.md` | 🔄 Monitor |
| Rai | RAI Reviewer | `.squad/agents/rai/charter.md` | 🛡️ RAI |
| Fact Checker | Devil's Advocate & Verification Agent | `.squad/agents/fact-checker/charter.md` | 🔍 Verifier |

## Project Context

- **Project:** draf
- **Created:** 2026-12-23
- **Owner:** Marc M.
- **App:** Draf, a run tracking app. "Draf" is South African for "run" and, in the Brabant dialect (Netherlands), means going all the way.
- **Web front-end:** React, for statistics and dashboards.
- **Run tracking app:** separate from the web front-end. Web technologies are an option only if they can keep tracking GPS reliably over a long run (to be verified).
- **Backend:** C# API.
- **Database:** PostgreSQL.
- **Hosting:** runs locally in Docker, must be movable to Azure, with serverless data processing (ingress of incoming runs).
- **Tracking app platform:** Android first.
- **Test data:** the owner has plenty of GPX files.
- **Cloud:** Azure; the Cloud-Architect focuses on Azure technologies.
- **Team:** four developer and specialist roles plus a Lead and a Tester.
