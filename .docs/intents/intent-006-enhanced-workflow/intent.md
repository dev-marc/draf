# Intent: Enhanced development workflow

- **ID:** intent-006
- **Status:** approved
- **Date:** 2026-12-24
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-24
- **Builds on:** [intent-001](../intent-001-ai-sdlc/intent.md)
- **Relevant ADRs:** none

## Problem

The current workflow asks the owner to approve an intent, a spec and a plan for
every change, whatever its size. That is too many approvals. It also has no
independent check of the work and no place for lessons learned. The earlier
Squad workflow had both, but with far more machinery than Draf needs.

## Desired outcome

The owner approves the goal and the finished change. In between, Claude Code
works on its own and stops only for big decisions.

1. **Grill:** The owner describes a change. Claude looks up the facts itself and
   questions the owner, one question at a time with a recommended answer, until
   both confirm the same understanding. The depth matches the size of the change.
2. **Intent (owner approves):** Claude writes `intent.md` with the decisions
   made and the acceptance criteria. If the look of the web or Android app
   changes, static HTML mockups based on the
   [style guide](../../designs/style-guide.html) go in a `designs/` subfolder.
   The owner approves them together with the intent.
3. **Plan and build:** Claude writes one short `plan.md`, which later also holds
   a short test result and a link to the pull request. There is no separate spec
   and no plan approval. Claude stops to ask only for architecture decisions, new
   dependencies and costs not already settled in the approved intent.
4. **Check:** A separate reviewer agent checks the work and compares built screens with
   the approved mockups. For new features and anything that touches GPS recording,
   stored runs, privacy or security, a separate tester agent checks it too. For smaller
   changes the reviewer also runs the tests. After a fix, only the agent that rejected
   the work checks the fix. After two failed fix attempts, the owner sees what is still
   rejected.
5. **Deliver (owner approves):** Claude pushes a branch and opens a GitHub pull
   request with a QA report in its description. New lessons learned are part of
   the same pull request. Only the owner merges.

### QA report

Made when the pull request is opened, and updated when later pushes change the
code. It contains:

- **Key code:** the new or changed snippets worth the owner's attention, as links
  to specific lines that GitHub shows as code, each with a reason. Chosen by the
  reviewer.
- **New dependencies:** name, version and reason, or "none".
- **New tests:** what each one proves.
- **All test runs:** command, passed, failed and skipped, plus what was not
  tested, such as checks on a phone. Reported by the tester, or by the reviewer if it
  checked alone.

## Affected users or systems

- The owner, and Claude Code when working in this repository.
- `AGENTS.md` and `.docs/workflows/ai-sdlc.md`.
- New Claude Code agents (reviewer and tester), an adapted `grilling` skill and a
  lessons-learned file.
- `.github/copilot-instructions.md`, which is removed.

## Constraints

- Claude Code only; Copilot is not supported.
- Text and documentation changes skip the grilling, intent, agent checks and QA
  report, but still arrive as a pull request. Every code change needs an intent.
- ADRs need no intent, and the owner approves each one. They are context for intents:
  each intent links to its relevant ADRs, and a new ADR must be accepted before anything
  is built on it.
- The `grilling` skill is an adapted copy of the one in
  [mattpocock/skills](https://github.com/mattpocock/skills) (MIT), kept in this
  repository with its license notice. The full plugin is not installed.
- Agents read the lessons-learned file before each change. New lessons take
  effect once the owner merges them.
- Secrets and real GPX files stay out of the repository, mockups and pull
  requests.

## Exclusions

- No changes to application behavior.
- No return of Squad's other roles, ceremonies, label workflows or templates.
- No automatic merging, deployment or scheduled agents.
- Existing intents stay unchanged as history.

## Acceptance criteria

- The workflow document describes the steps above, and `AGENTS.md` agrees with it.
- Links to the workflow document work. `AGENTS.md` currently points to
  `.docs/workflow/`, while the folder is `.docs/workflows/`.
- Claude Code finds the reviewer, the tester and the `grilling` skill in this
  repository.
- The reviewer and tester are instructed to report problems, not fix the code
  they check.
- The first code change after this one completes the whole flow, including a pull
  request with a QA report.

## Prerequisite

GitHub's command-line tool (`gh`) is signed in on the owner's machine before the
first pull request is opened.

## Open questions

None. The owner decided that this change itself already follows the new flow:
approving this intent was enough to start building.

## Changes after approval

- 2026-12-24: the owner approved lighter checks to save tokens: only the reviewer for
  small changes, a cheaper model for the tester, and checks after a fix limited to that
  fix. The original intent had both agents check every code change.
- 2026-12-24: the owner made ADRs explicit context for intents, with links from each
  intent and new ADRs accepted before building.
