# Spec: AI-native SDLC

- **ID:** intent-001
- **Status:** Bootstrap record; stage approval not separately recorded
- **Date:** 2026-12-23
- **Intent:** [intent.md](intent.md)

## Requirements

- Repository instructions guide Claude and Copilot to the same workflow.
- Every repository change has linked intent, spec, and plan artifacts and
  explicit human review gates before implementation.
- Artifacts are versionable, and approvals are not invented. No commits,
  deployments, or external automation happen without authorization.
- A first ADR records established architecture decisions, sources, tradeoffs,
  and open questions without treating proposals as implemented facts.
- Existing application behavior and unrelated local configuration are untouched.

## Acceptance

The workflow is discoverable from both agents' instruction files; the artifact
locations, review sequence, and ADR procedure are actionable. The baseline ADR
distinguishes existing functionality from planned functionality. Documentation
links resolve and the Git diff contains only this workflow setup.
