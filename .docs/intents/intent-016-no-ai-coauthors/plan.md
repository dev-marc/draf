# Plan: No AI co-authors in commits

## Affected parts

- `AGENTS.md`: the rule for every agent.
- `.claude/settings.json`: new shared Claude Code settings that turn both lines off.

## Steps

1. Add the rule and the settings.
2. Let new Claude Code sessions commit in scratch repositories, with and without the settings.
3. Have the reviewer check the work.

## Risks

- A wrong setting name would be ignored silently. The test without the settings shows that the
  line appears by default, so its absence proves that the setting works.

## Verification

- Parse the settings file and check that Git tracks it.
- Compare the test commits. The scratch repositories have no `AGENTS.md`, so that only the
  setting is tested.
- Look for either line in this change's own commits and pull request.

## Check

`reviewer` only: a small, low-risk change to one rule and one settings file.

## Test result

- `.claude/settings.json` parses, and both values are empty text.
- Claude Code 2.1.357, one new session per scratch repository: without the settings the commit
  ended with a `Co-Authored-By: Claude` line, with the settings it did not.
- Not tested: a pull request made by a new session, and whether Copilot follows the rule.
- Reviewer: approved `e10c43c`, without fixes. The remarks are in the pull request.

## Pull request

- https://github.com/dev-marc/draf/pull/12
