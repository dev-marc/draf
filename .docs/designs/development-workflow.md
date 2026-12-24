# Development workflow

How a change to Draf gets from idea to `main`. The owner decides at the lime steps;
Claude Code does the rest. The rules themselves are in the
[change workflow](../workflows/ai-sdlc.md). If this page and the rules differ, the
rules apply.

## From idea to merge

```mermaid
flowchart TD
    decision(["Owner starts an ADR"]) --> adr["Claude Code drafts the ADR<br/>as proposed"]
    adr --> accept{"Owner accepts<br/>the decision?"}
    accept -->|Not yet| adr
    accept -->|Yes| adrs[("Accepted ADRs")]
    adrs -.->|Context| grill

    idea(["Owner describes a change"]) --> route{"Only documentation<br/>or interface wording?"}

    route -->|No| grill["1. Grill<br/>One question at a time"]
    grill -.->|"New big decision"| adr
    grill --> intent["2. Intent<br/>intent.md, plus mockups<br/>if the look changes"]
    intent --> approve{"Owner approves<br/>the intent?"}
    approve -->|Not yet| grill
    approve -->|Yes| build["3. Plan and build<br/>plan.md, code and tests"]

    build --> check["4. Check<br/>Reviewer, and the tester<br/>if new or risky"]
    check --> verdict{"Approved?"}
    verdict -->|"No, at most two fix attempts"| build
    verdict -->|"Still rejected"| stuck["Owner sees what is<br/>rejected and decides"]
    stuck -->|"Gives directions"| build
    stuck -->|"Wants the pull request anyway"| pr
    verdict -->|Yes| pr["5. Deliver<br/>Pull request with QA report<br/>and new lessons"]

    route -->|Yes| docs["Make the change and<br/>run the checks it affects"]
    docs --> docspr["Pull request<br/>without QA report"]

    pr --> merge{"Owner approves<br/>the pull request?"}
    docspr --> merge
    merge -->|Yes| done(["Owner merges to main"])
    merge -->|"Changes requested"| rework["Claude Code updates the change;<br/>code is checked again"]
    rework --> merge

    classDef owner fill:#C8FF00,stroke:#0B0B0C,color:#0B0B0C
    class decision,accept,idea,approve,stuck,merge,done owner
```

An ADR records a lasting decision; an intent describes one change. ADRs are context for
intents, so each intent links to the ones it builds on. If the questions reveal a new big
decision, the owner accepts an ADR for it before anything is built on it. ADRs also reach
`main` through a pull request, on their own or together with the change that needs them.

Changes to agents, skills or workflow rules are not documentation: they take the full
route.

## When Claude Code stops during the build

```mermaid
flowchart TD
    work["Planning, building or fixing"] --> goal{"Must the goal or an<br/>approved mockup change?"}
    goal -->|Yes| ask["Ask the owner"]
    goal -->|No| big{"Architecture decision,<br/>new dependency or costs?"}
    big -->|No| go["Carry on"]
    big -->|Yes| settled{"Settled in the approved<br/>intent, and any needed<br/>ADR accepted?"}
    settled -->|Yes| go
    settled -->|No| ask

    classDef owner fill:#C8FF00,stroke:#0B0B0C,color:#0B0B0C
    class ask owner
```

## Who checks the change

```mermaid
flowchart TD
    built["Change is built"] --> risk{"New feature, or touches<br/>GPS recording, stored runs,<br/>privacy or security?"}
    risk -->|"Yes, or in doubt"| both["Reviewer and tester"]
    risk -->|No| one["Reviewer only,<br/>also runs the tests"]
    one -->|"Not small after all"| both
    both --> result{"Approved?"}
    one --> result
    result -->|Yes| deliver["Pull request"]
    result -->|No| fix["Builder fixes it"]
    fix --> again["Only the agent that rejected it<br/>checks the fix"]
    again --> result
```

This keeps the checks independent without using more tokens than needed:

- **Small changes** get one checker instead of two.
- **The tester** runs on a cheaper model (Sonnet), because much of its work is running
  commands. The reviewer uses the same model as the session, because it has to judge.
- **After a fix**, only the fix and what it affects are checked again. The other agent
  returns only if the fix affects what it approved. After two failed fix attempts, the
  owner decides.

## Who does what

| Who | Does | Does not |
|-----|------|----------|
| Owner | Starts an ADR or a change, answers the questions, approves the ADR or the intent and mockups, decides on big decisions, merges | Approve a spec or plan |
| Claude Code (builder) | Asks the questions, writes the intent and plan, builds, tests and opens the pull request | Approve its own work, merge or deploy |
| [Reviewer](../../.claude/agents/reviewer.md) | Compares the change with the intent and mockups, picks the key code for the QA report, runs the tests for small changes | Fix what it finds |
| [Tester](../../.claude/agents/tester.md) | For new features and risky changes: runs the checks, judges the tests, reports all test runs | Fix what it finds |

## What is kept where

| What | Where |
|------|-------|
| Goal, decisions and acceptance criteria | `intent.md` in the [intent folder](../intents/) |
| Mockups | `designs/` in the intent folder |
| Steps, short test result and pull request link | `plan.md` in the intent folder |
| QA report | Pull request description |
| Lessons for later changes | [Lessons learned](../workflows/lessons-learned.md) |
| Significant architecture decisions | [ADRs](../adr/) |
