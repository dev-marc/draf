# Plan: Enhanced development workflow

- **Date:** 2026-12-24
- **Intent:** [intent.md](intent.md)
- **Pull request:** <https://github.com/dev-marc/draf/pull/2>

## Steps

1. Rewrite `.docs/workflows/ai-sdlc.md` with the new flow, and shorten
   `AGENTS.md` to match it with working links.
2. Add the reviewer and tester in `.claude/agents/`, without file-editing tools.
3. Add the adapted `grilling` skill in `.claude/skills/grilling/` with its
   license notice.
4. Add `.docs/workflows/lessons-learned.md`, started with the lessons from the
   Squad period that still apply to the current code.
5. Remove `.github/copilot-instructions.md`.
6. Add diagrams of the workflow in `.docs/designs/development-workflow.md` and link to
   them from the README (requested by the owner during the build). Repair the broken
   documentation links found along the way.
7. Add lighter checks and make ADRs explicit context for intents (both requested by the
   owner during the build).
8. Have the reviewer and tester check the result, then open the pull request.

## Verification

- Relative links in the new and changed documents resolve.
- The agent and skill files have valid front matter and Claude Code finds them.
- No remaining references to the removed file or the old path outside history.
- All diagrams render.
- The test commands named in the tester's instructions work.

## Check

Reviewer and tester for the first two checks. Only the reviewer for the edits after
that, because they change a few workflow documents and no application code.

## Risks

- The reviewer and tester can run shell commands, so not editing files is partly
  an instruction rather than a hard limit.
- The complete flow is only proven by the next code change.

## Results

- First check: the tester approved; the reviewer rejected one lesson about GPS times that
  contradicted the app design. Fixed, together with the smaller remarks.
- App 240 tests, web 18 and backend 23 passed; both type checks succeeded.
- A fresh Claude Code session found both agents and the skill.
- All three diagrams rendered locally with Mermaid 11.
- Second check: reviewer and tester approved. The web build and `docker compose config`
  succeeded; `docker compose build` was skipped because Docker was not running.
- Third check, of the later edits: the reviewer rejected the tester's description, which
  still called for the tester on every change. Fixed, together with four smaller remarks,
  and then approved.
