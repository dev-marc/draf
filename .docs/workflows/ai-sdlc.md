# AI-native change workflow

This is Draf's manual, human-controlled starting point, adapted from
[Anthropic's AI-native SDLC playbook](https://claude.com/resources/articles/the-ai-native-sdlc-playbook).
The repository is the source of truth for the artifacts. No stage is triggered
automatically, and a conversation is not a substitute for the recorded artifacts.

## For every change

Create a folder under `.docs/intents/` named `intent-NNN-<slug>`, for example
`intent-001-ai-sdlc`. Use the next available sequential three-digit number from
001 to 999 and a short, descriptive, lowercase slug of letters and numbers
separated by hyphens. The identifier remains `intent-NNN`: never reuse a number,
even with a different slug. If the range is exhausted, ask the owner how to
proceed. Place the following files in that folder. Keep them brief for small
changes, but do not skip a stage. Link an issue or incident when one exists.
Questions or explanations that do not change the repository do not need
artifacts.

1. **Intent:** Write `intent.md` in the requester's terms: problem, desired
   outcome, affected users or systems, constraints, exclusions, and open
   questions. Ask for the owner's review; stop until the owner accepts it.
2. **Spec:** From the accepted intent, write `spec.md`: scope, observable
   requirements and acceptance criteria, design and data impact, relevant
   security and privacy considerations, and unresolved concerns. Ask the owner
   to resolve concerns and approve the spec before planning.
3. **Plan:** From the approved spec, inspect the repository and write `plan.md`:
   affected files or components, ordered implementation steps, risks and
   alternatives, and concrete verification. Use Claude Code plan mode if
   available; otherwise perform the planning investigation without changing
   application files. Ask for human approval before implementation.
4. **Build and test:** Implement the approved plan, run focused tests and
   other appropriate checks, and update directly affected documentation. If
   the scope, design, or plan materially changes, update the affected artifacts
   and obtain renewed approval before proceeding.
5. **Review and deliver:** Compare the diff and test results with the spec and
   plan; report failures, unverified risks, and any human or device checks
   still needed. Record review findings with the change or its linked PR.
   The human decides whether to approve and deploy. Production issues return
   to this process as new intent.

Each artifact records its status (`draft`, `approved`, or `superseded`), the
reviewer and date when approved, and links to the preceding artifact. Only record
approval after an explicit human decision. An approval can cover multiple
artifacts only when the human has reviewed and explicitly accepted each one.
If approval or a necessary decision is missing, ask and wait; do not infer it
from the original request. The workflow artifacts may be edited before their
approval; application and unrelated files may not be changed before plan
approval.

The artifacts are intended to be versioned alongside the change so Git and PR
history provide traceability. Do not create commits, PRs, deployments, hooks,
or external automation without the user's authorization.

## Architecture decisions

Keep significant decisions in [`.docs/adr/`](../adr/). Before work, read applicable ADRs
and distinguish accepted decisions, proposed defaults, and implemented
behavior. For a new or changed major decision, draft an ADR named
`adr-NNN-<slug>.md`, using the next available sequential three-digit number from
001 to 999 and the same short slug format as intents. Never reuse an ADR number,
even with a different slug. If the range is exhausted, ask the owner how to
proceed. Record context, decision, alternatives, consequences, status, date,
and sources. The owner approves it; when replacing an accepted decision, link
the old and new records and mark the old one superseded after approval.

## Starting a change

Tell the assistant what you want in your own words. It will prepare the intent,
ask for review, and guide the spec and plan gates. For an existing change,
provide its `.docs/intent/intent-NNN-<slug>/` path so the assistant can resume from
the recorded status.
