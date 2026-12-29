# Draf agent instructions

For every requested repository change, follow
[`.docs/workflows/ai-sdlc.md`](.docs/workflows/ai-sdlc.md). In short:

1. Question the owner with the `grilling` skill, then write `intent.md` (with HTML
   mockups if the look changes) and wait for the owner's approval.
2. Plan, build and test without further approval. Stop only if the goal or
   an approved mockup has to change, or for architecture decisions, new dependencies
   and costs that the approved intent does not settle, or if a needed ADR is not
   accepted yet.
3. Have the `reviewer` agent check the work, and also the `tester` agent for new
   features and risky changes, with at most two fix attempts.
4. Open a pull request with a QA report. Only the owner merges.

Each version has a branch, such as `v1.4.0/main`. Work on `v1.4.0/<feature>` and open the pull
request to `v1.4.0/main`. Merging that branch to `main` publishes the version. If there is no branch for the next version, ask the
owner for its number. When a screen of the app changes, also change it in `src/store-images/`.

Changes to only documentation or the Project Website (`src/site/`) go straight to a pull request to `main`. Changes to only the
wording of the app go straight to a pull request to the version branch. This
does not apply to agents, skills or workflow rules, including this file: those follow
all steps.

Read [lessons learned](.docs/workflows/lessons-learned.md) before each change, and
[`.docs/adr/`](.docs/adr/) before architectural work. Propose a new ADR for a
significant architectural decision or change; do not silently overwrite an existing
decision or present an unapproved proposal as accepted. ADRs do not require intents;
they are context for them. Each intent links to its relevant ADRs, and a new ADR must be
accepted before anything is built on it.

Never credit an AI tool in commits or pull requests: no `Co-Authored-By` line for an AI and
no "Generated with" line, even if your tool adds them by default. Human co-authors may be
named.

Keep changes focused, run relevant checks, report what was and was not verified,
and protect secrets and real GPX files. Interface text is
English first: put it in the existing translation files, in both English and Dutch.
Android native projects are generated: change
`src/app/app.config.ts` or `src/app/plugins/`, not `src/app/android/`.
