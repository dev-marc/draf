# Development workflow

How a change to Draf gets from idea to `main`. Green steps are for a human, the owner; black
steps are for Claude Code. The rules themselves are in the
[change workflow](../workflows/ai-sdlc.md). If this page and the rules differ, the rules
apply.

## The usual route

```mermaid
%%{init: {"flowchart": {"rankSpacing": 25, "nodeSpacing": 25}}}%%
flowchart LR
    intent(["Intent"]) --> grill["Agent grill"]
    grill --> visual{"Visual<br/>change?"}
    visual -->|Yes| mockup["Agent mockup"]
    mockup --> approve(["Approval"])
    visual -->|No| approve
    approve --> build["Agent build"]
    build --> review["Agent review"]
    build --> test["Agent test"]
    review --> pr(["PR review"])
    test --> pr

    subgraph legend["Legend"]
        human(["Human"]) ~~~ claude["Claude"]
    end

    classDef default fill:#0B0B0C,stroke:#8A8A8A,color:#FFFFFF
    classDef owner fill:#C8FF00,stroke:#0B0B0C,color:#0B0B0C
    class intent,approve,pr,human owner
    style legend fill:none,stroke:#8A8A8A
```

1. **Intent**: the owner describes a change.
2. **Agent grill**: Claude Code asks one question at a time and writes the answers down in
   `intent.md`.
3. **Agent mockup**: only for a visual change, Claude Code makes HTML mockups.
4. **Approval**: the owner approves the intent, together with any mockups, before anything is
   built.
5. **Agent build**: Claude Code writes `plan.md`, the code and the tests.
6. **Agent review and agent test**: separate agents check the work. The tester joins only
   for new features and risky changes. Rejected work goes back to the build, at most two
   times; after that the owner decides.
7. **PR review**: the owner reads the pull request with its QA report, and merges it or asks
   for changes. Changed code is checked again.

## Other routes

Changes to only documentation or interface wording skip the questions, the intent and the
QA report:

```mermaid
flowchart LR
    idea(["Request"]) --> change["Agent change"] --> pr(["PR review"])

    classDef default fill:#0B0B0C,stroke:#8A8A8A,color:#FFFFFF
    classDef owner fill:#C8FF00,stroke:#0B0B0C,color:#0B0B0C
    class idea,pr owner
```

Architecture decisions (ADRs) start with the owner, or with a big decision that comes up
during the grill or build:

```mermaid
flowchart LR
    decision(["Decision"]) --> draft["Agent draft"] --> accept(["Owner accepts"]) --> context["Context for intents"]

    classDef default fill:#0B0B0C,stroke:#8A8A8A,color:#FFFFFF
    classDef owner fill:#C8FF00,stroke:#0B0B0C,color:#0B0B0C
    class decision,accept owner
```

An ADR records a lasting decision; an intent describes one change. ADRs are context for
intents, so each intent links to the ones it builds on. If the questions reveal a new big
decision, the owner accepts an ADR for it before anything is built on it. ADRs also reach
`main` through a pull request, on their own or together with the change that needs them.

Changes to agents, skills or workflow rules are not documentation: they take the full
route.

## When Claude Code stops during the build

```mermaid
flowchart LR
    goal{"Goal or mockup<br/>must change?"} -->|No| big{"Big decision<br/>not settled?"}
    big -->|No| go["Carry on"]
    goal -->|Yes| ask(["Ask the owner"])
    big -->|Yes| ask

    classDef default fill:#0B0B0C,stroke:#8A8A8A,color:#FFFFFF
    classDef owner fill:#C8FF00,stroke:#0B0B0C,color:#0B0B0C
    class ask owner
```

A big decision is an architecture decision, a new dependency or a cost. It is settled if the
approved intent covers it and any ADR it needs is accepted.

## Who checks the change

```mermaid
flowchart LR
    risk{"New or risky?"} -->|No| one["Reviewer"]
    risk -->|"Yes, or in doubt"| both["Reviewer and tester"]
    one --> pr["Pull request"]
    both --> pr

    classDef default fill:#0B0B0C,stroke:#8A8A8A,color:#FFFFFF
```

New means a new feature. Risky means that the change touches GPS recording, stored runs,
privacy or security. The reviewer runs the tests when it checks alone, and calls for the
tester if the change is not small after all.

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
