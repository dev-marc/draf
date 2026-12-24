# Development workflow

How a change to Draf gets from idea to `main`. The owner decides at the lime steps;
Claude Code does the rest. The rules themselves are in the
[change workflow](../workflows/ai-sdlc.md). If this page and the rules differ, the
rules apply.

## From idea to merge

```mermaid
flowchart TD
    idea(["Owner describes a change"]) --> route{"Only documentation<br/>or wording?"}

    route -->|No| grill["1. Grill<br/>One question at a time"]
    grill --> intent["2. Intent<br/>intent.md, plus mockups<br/>if the look changes"]
    intent --> approve{"Owner approves<br/>the intent?"}
    approve -->|Not yet| grill
    approve -->|Yes| build["3. Plan and build<br/>plan.md, code and tests"]

    build --> check["4. Check<br/>Reviewer and tester,<br/>separate from the builder"]
    check --> verdict{"Both approve?"}
    verdict -->|"No, at most two fix attempts"| build
    verdict -->|"Still rejected"| stuck["Owner sees what is<br/>rejected and decides"]
    verdict -->|Yes| pr["5. Deliver<br/>Pull request with QA report<br/>and new lessons"]

    route -->|Yes| docs["Make the change and<br/>run the checks it affects"]
    docs --> docspr["Pull request<br/>without QA report"]

    pr --> merge{"Owner approves<br/>the pull request?"}
    docspr --> merge
    merge -->|Yes| done(["Owner merges to main"])
    merge -->|"Changes requested"| rework["Claude Code updates the change;<br/>code is checked again"]
    rework --> merge

    classDef owner fill:#C8FF00,stroke:#0B0B0C,color:#0B0B0C
    class idea,approve,stuck,merge,done owner
```

## When Claude Code stops during the build

```mermaid
flowchart TD
    work["Planning, building or fixing"] --> goal{"Must the goal or an<br/>approved mockup change?"}
    goal -->|Yes| ask["Ask the owner"]
    goal -->|No| big{"Architecture decision,<br/>new dependency or costs?"}
    big -->|No| go["Carry on"]
    big -->|Yes| settled{"Settled in the<br/>approved intent?"}
    settled -->|Yes| go
    settled -->|No| ask

    classDef owner fill:#C8FF00,stroke:#0B0B0C,color:#0B0B0C
    class ask owner
```

## Who does what

| Who | Does | Does not |
|-----|------|----------|
| Owner | Answers the questions, approves the intent and mockups, decides on big decisions, merges | Approve a spec or plan |
| Claude Code (builder) | Asks the questions, writes the intent and plan, builds, tests and opens the pull request | Approve its own work, merge or deploy |
| [Reviewer](../../.claude/agents/reviewer.md) | Compares the change with the intent and mockups, picks the key code for the QA report | Fix what it finds |
| [Tester](../../.claude/agents/tester.md) | Runs the checks, judges the tests, reports all test runs | Fix what it finds |

## What is kept where

| What | Where |
|------|-------|
| Goal, decisions and acceptance criteria | `intent.md` in the [intent folder](../intents/) |
| Mockups | `designs/` in the intent folder |
| Steps, short test result and pull request link | `plan.md` in the intent folder |
| QA report | Pull request description |
| Lessons for later changes | [Lessons learned](../workflows/lessons-learned.md) |
| Significant architecture decisions | [ADRs](../adr/) |
