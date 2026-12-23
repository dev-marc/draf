# Draf agent instructions

For every requested repository change, follow the process in
[`docs/workflow/ai-sdlc.md`](docs/ai-sdlc.md): write and obtain human approval for
`intent.md`, then `spec.md`, then `plan.md` before implementation. Keep the
three artifacts together in `intent/intent-NNN/`, and update the plan if
implementation changes. Do not assume approval or commit without permission.

Read [`docs/adr/`](docs/adr/) before architectural work. Propose a new ADR
for a significant architectural decision or change; do not silently overwrite
an existing decision or present an unapproved proposal as accepted. ADR's do not require intents.

Keep changes focused, run relevant checks, report what was and was not verified,
and protect secrets and real GPX files. Use the existing Dutch translation files
for interface text. Android native projects are generated: change
`mobile/app.config.ts` or `mobile/plugins/`, not `mobile/android/`.
