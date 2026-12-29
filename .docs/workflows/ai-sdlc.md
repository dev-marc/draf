# Change workflow

The owner approves the goal and the finished change. In between, Claude Code works
on its own and stops only for big decisions. The reasons behind this workflow are in
[intent-006](../intents/intent-006-enhanced-workflow/intent.md).

## Where work starts

The owner starts with one of two things:

- **An ADR** records a lasting decision and why it was made. It is context for intents.
- **An intent** describes one change to make now. It links to the ADRs it builds on
  instead of repeating their reasoning.

One ADR can guide many intents, and many intents need no new ADR.

## Which route

| Change | Route |
|--------|-------|
| Anything that affects the application, tests, build, tooling, agents, skills or workflow rules | All steps below |
| Only documentation, or only the wording of the Project Website | Make the change on a new branch from an up-to-date `main`, run the checks it can affect, open a pull request to `main` |
| Only the wording of the app or the store | The same, from and to the branch of the version |
| ADR | See [Architecture decisions](#architecture-decisions) |
| Question or explanation | No artifacts |

If it is unclear which route applies, take the full one.

## Branches

Each version has one branch, and its name decides the version number
([ADR 016](../adr/adr-016-one-branch-per-version.md)):

| Branch | Starts from | Pull request to | Merging it |
|---|---|---|---|
| `v1.4.0/main` | `main` | `main` | Publishes version 1.4.0 |
| `v1.4.0/<feature>` | `v1.4.0/main` | `v1.4.0/main` | Publishes nothing |
| Any other name, only for documentation and the Project Website | `main` | `main` | Publishes at most the Project Website |

Only the owner merges, also into a version branch, and decides the number of the next version. Ask for it if there is no branch
for that version yet. An urgent fix gets its own version, such as `v1.4.1/main`. When `main` changes meanwhile, merge it into the version branch.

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
- relevant ADRs: links to the ADRs this change builds on, or "none";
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

Work on a new branch from the up-to-date branch of the version; see [Branches](#branches). Write a short `plan.md` next to the
intent: affected parts, steps, risks and how to verify the result. It needs no
approval. Keep it correct when the implementation changes.

Build it, add tests for new behavior, run the relevant checks and update affected
documentation. Write what is new for runners in `src/store/<language>/release-notes.txt`, in English and Dutch. The notes
of a version are for all its features together, in at most 500 characters. If a screen of the app changes, change it in
[`src/store-images/`](../../src/store-images/) too, so that Google Play shows the app as it is. Stop and ask the owner only if:

- the goal or an approved mockup has to change;
- there is an architecture decision, a new dependency or a cost that the approved
  intent does not settle;
- an ADR that the change needs is not accepted yet.

## 4. Check

Choose the check and record it in `plan.md` with a short reason:

| Change | Checked by |
|--------|------------|
| Small and low-risk | `reviewer`, which also runs the tests |
| New feature, or anything that touches GPS recording, stored runs, privacy or security | `reviewer` and `tester`, separately |

If in doubt, use both. If the reviewer finds that a change was wrongly called small,
start the tester too.

Commit the work first. Give each agent the intent folder, the branch and which check
applies, not the builder's opinion of the work. If the intent has mockups, also give the
reviewer screenshots of the built screens, saved outside the repository, or say why they
could not be made. The agents report problems and do not fix them.

If an agent rejects the work, fix it and have only that agent check again. Give it the
commit it checked before, so it looks only at the fix and what the fix affects. Use the
other agent again only if the fix affects what it approved. After two failed fix
attempts, stop and show the owner what is still rejected and why. Open a pull request
with rejected work only if the owner asks for it.

## 5. Deliver (owner approves)

1. Add lessons worth keeping to [lessons learned](lessons-learned.md). They take
   effect once the owner merges them.
2. Record a short test result in `plan.md`, commit and push the branch.
3. Open a pull request to the branch of the version, or to `main` for a whole version, with a summary, a link to the intent and the QA report.
4. Add the pull request link to `plan.md` and push that.

Only the owner merges. If later pushes change the code, have those changes checked as in
step 4 and update the QA report. An approved intent allows the agent to commit, push its own
branch and open the pull request. It does not allow merging, deploying or force
pushing. A request for a documentation or wording change, or for an ADR, allows the same.

### QA report

Put this in the pull request description, not in a file. Changes on the documentation
route do not need one.

```markdown
## QA report

### Key code
<!-- Chosen by the reviewer. A reason, then a link on its own line; GitHub shows it as code. -->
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
<!-- Which agents checked it and why, their verdicts, the number of fix attempts, and any remaining remarks. -->
```

Use the full commit SHA of a pushed commit, so the links keep showing the reviewed
code. Never put secrets or real GPX data in a pull request.

## Architecture decisions

Keep significant decisions in [`.docs/adr/`](../adr/). Distinguish accepted decisions,
proposed defaults and implemented behavior. For a new or changed major decision, draft
`adr-NNN-<slug>.md` with status `proposed` and the next three-digit number never used
before. Record context, decision, alternatives, consequences, status, date and sources.
An ADR needs no intent or QA report.

If the questions for an intent, or the build, reveal a significant decision that no
accepted ADR covers, draft an ADR for it. The owner must accept it before anything is
built on it.

Deliver an ADR in its own pull request, or in the pull request of the change that needs
it. When the owner explicitly approves the decision, in chat or on the pull request,
change the status to `accepted` in that same pull request, before the owner merges it.
Merging alone does not count as approval of a proposed ADR. When replacing an accepted
decision, link the old and new records and mark the old one superseded after approval.
