# Draf agent instructions

For every requested repository change, follow
[`.docs/workflows/ai-sdlc.md`](.docs/workflows/ai-sdlc.md). In short:

1. Question the owner with the `grilling` skill, then write `intent.md` (with HTML
   mockups if the look changes) and wait for the owner's approval.
2. Plan, build and test without further approval. Stop only for architecture
   decisions, new dependencies and costs that the approved intent does not settle.
3. Have the `reviewer` and `tester` agents check the work, with at most two fix
   attempts.
4. Open a pull request with a QA report. Only the owner merges.

Wording and documentation changes go straight to a pull request.

Read [lessons learned](.docs/workflows/lessons-learned.md) before each change, and
[`.docs/adr/`](.docs/adr/) before architectural work. Propose a new ADR for a
significant architectural decision or change; do not silently overwrite an existing
decision or present an unapproved proposal as accepted. ADRs do not require intents.

Keep changes focused, run relevant checks, report what was and was not verified,
and protect secrets and real GPX files. Use the existing Dutch translation files
for interface text. Android native projects are generated: change
`src/app/app.config.ts` or `src/app/plugins/`, not `src/app/android/`.
