# Intent: No AI co-authors in commits

- **ID:** intent-016
- **Status:** approved
- **Date:** 2026-12-25
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-25
- **Relevant ADRs:** none

## Problem

AI tools add themselves to the project's Git history. Claude Code and Copilot both end commit
messages with a `Co-Authored-By` line, and Claude Code adds a "Generated with Claude Code"
line to pull requests. This is their default, and nothing in the repository turns it off.

## Desired outcome

New commits and pull requests made by agents no longer credit an AI tool.

## Affected users and systems

- The owner, and any agent that commits or opens pull requests in this repository.
- `AGENTS.md` and Claude Code's shared project settings. The app and website do not change.

## Decisions

- `AGENTS.md` gets a rule: agents add no AI co-author or "generated with" lines to commits or
  pull requests. Human co-authors may still be named.
- A new, shared `.claude/settings.json` sets `attribution.commit` and `attribution.pr` to empty
  text, which turns both lines off in Claude Code itself.
- No new dependencies or costs.

## Exclusions

- Rewriting existing commits or pull requests.
- A Git hook or automatic check that removes or rejects these lines.
- Other mentions of AI, such as the agents and verdicts in a QA report.

## Acceptance criteria

1. `AGENTS.md` contains the rule, and it applies to every agent.
2. `.claude/settings.json` is valid, is tracked by Git, and sets both values to empty text.
3. A test commit made by a new Claude Code session with these settings has no AI co-author line.
4. The commits and the pull request of this change contain neither line.

## Risks

- Copilot and other agents depend on following the rule, so a line can still slip through.
- Branches made before this change get it only after they include the new `main`.

## Open questions

None.
