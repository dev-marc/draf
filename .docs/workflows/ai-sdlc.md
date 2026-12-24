# Change workflow

The owner approves the goal and the finished change. In between, Claude Code works
on its own and stops only for big decisions. The reasons behind this workflow are in
[intent-006](../intents/intent-006-enhanced-workflow/intent.md).

## Which route

| Change | Route |
|--------|-------|
| Anything that affects the application, tests, build, tooling, agents, skills or workflow rules | All steps below |
| Only documentation, or only the wording of interface text | Make the change on a new branch from an up-to-date `main`, run the checks it can affect, open a pull request |
| ADR | See [Architecture decisions](#architecture-decisions) |
| Question or explanation | No artifacts |

If it is unclear which route applies, take the full one.

## 1. Grill

Read [lessons learned](lessons-learned.md), the applicable [ADRs](../adr/) and the
relevant code. Then use the `grilling` skill to question the owner until both confirm
the same understanding. Match the depth to the size of the change.

## 2. Intent (owner approves)

Create `.docs/intents/intent-NNN-<slug>/intent.md`. Use the next three-digit number
never used before, also checking Git history for deleted intents, and a short
lowercase slug with hyphens. Record:

- status (`draft`, `approved` or `superseded`), date, approver and approval date;
- problem, desired outcome, affected users or systems, constraints and exclusions;
- the decisions made, including architecture, new dependencies and costs;
- acceptance criteria that can be checked, and open questions.

If the look of the web or Android app changes, add static HTML mockups in a
`designs/` subfolder, based on the [style guide](../designs/style-guide.html). Use
made-up run data. Mockups show layout and style; they do not predict exactly how the
Android app renders.

Ask the owner to approve the intent and mockups together, and wait. Record approval
only after an explicit decision by the owner. If the goal or a mockup has to change
later, ask for approval again.

## 3. Plan and build

Work on a new branch from an up-to-date `main`. Write a short `plan.md` next to the
intent: affected parts, steps, risks and how to verify the result. It needs no
approval. Keep it correct when the implementation changes.

Build it, add tests for new behavior, run the relevant checks and update affected
documentation. Stop and ask the owner only if:

- the goal or an approved mockup has to change;
- there is an architecture decision, a new dependency or a cost that the approved
  intent does not settle.

## 4. Check

Commit the work, then start the `reviewer` and `tester` agents separately. Give each
the intent folder and the branch, not the builder's opinion of the work. If the intent
has mockups, also give the reviewer screenshots of the built screens, saved outside the
repository, or say why they could not be made. The agents report problems and do not fix
them.

If either rejects the work, fix it and have both check again. After two failed fix
attempts, stop and show the owner what is still rejected and why. Open a pull request
with rejected work only if the owner asks for it.

## 5. Deliver (owner approves)

1. Add lessons worth keeping to [lessons learned](lessons-learned.md). They take
   effect once the owner merges them.
2. Record a short test result in `plan.md`, commit and push the branch.
3. Open a pull request with a summary, a link to the intent and the QA report.
4. Add the pull request link to `plan.md` and push that.

Only the owner merges. If later pushes change the code, have it checked again and
update the QA report. An approved intent allows the agent to commit, push its own
branch and open the pull request. It does not allow merging, deploying or force
pushing. A request for a documentation or wording change, or for an ADR, allows the same.

### QA report

Put this in the pull request description, not in a file. Changes on the documentation
route do not need one.

```markdown
## QA report

### Key code
<!-- From the reviewer. A reason, then a link on its own line; GitHub shows it as code. -->
Why this matters:

https://github.com/dev-marc/draf/blob/<full commit SHA>/<path>#L10-L25

### New dependencies
<!-- Name, version and reason, or "None". -->

### New tests
<!-- What each new test proves, or "None" with the reason. -->

### Test runs
| Command | Passed | Failed | Skipped |
|---------|--------|--------|---------|

### Not tested
<!-- For example checks on a phone, with steps for the owner. -->

### Verdicts
<!-- Reviewer and tester, the number of fix attempts, and any remaining remarks. -->
```

Use the full commit SHA of a pushed commit, so the links keep showing the reviewed
code. Never put secrets or real GPX data in a pull request.

## Architecture decisions

Keep significant decisions in [`.docs/adr/`](../adr/). Distinguish accepted decisions,
proposed defaults and implemented behavior. For a new or changed major decision, draft
`adr-NNN-<slug>.md` with the next three-digit number never used before. Record
context, decision, alternatives, consequences, status, date and sources. An ADR needs
no intent or QA report. Deliver it in a pull request with status `proposed`, and change
that to `accepted` only after the owner explicitly approves the decision. When replacing an accepted decision, link
the old and new records and mark the old one superseded after approval.
