# Plan: Enhanced development workflow

- **Date:** 2026-12-24
- **Intent:** [intent.md](intent.md)
- **Pull request:** not opened yet

## Steps

1. Rewrite `.docs/workflows/ai-sdlc.md` with the new flow, and shorten
   `AGENTS.md` to match it with working links.
2. Add the reviewer and tester in `.claude/agents/`, without file-editing tools.
3. Add the adapted `grilling` skill in `.claude/skills/grilling/` with its
   license notice.
4. Add `.docs/workflows/lessons-learned.md`, started with the lessons from the
   Squad period that still apply to the current code.
5. Remove `.github/copilot-instructions.md`.
6. Have the reviewer and tester check the result, then open the pull request.

## Verification

- Relative links in the new and changed documents resolve.
- The agent and skill files have valid front matter and Claude Code finds them.
- No remaining references to the removed file or the old path outside history.
- No application files change, so the application test suites are not needed.

## Risks

- The reviewer and tester can run shell commands, so not editing files is partly
  an instruction rather than a hard limit.
- The complete flow is only proven by the next code change.

## Results

Pending.
