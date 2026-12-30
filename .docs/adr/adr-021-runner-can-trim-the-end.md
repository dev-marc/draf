# ADR 021: A runner can permanently trim the end of a recording

- **Status:** Accepted
- **Decision date:** 2026-12-30
- **Record date:** 2026-12-30

## Context

A runner who forgets to stop a recording gets an activity with a wrong time, distance and route.
[ADR 003](adr-003-phone-first-storage.md) says that the phone always keeps the full original of every run. Until now, the points of a finished
activity therefore never change: the runner can only edit its details, or delete it completely.

## Decision

- The runner can delete the end of a finished activity, from a chosen moment. This always needs a confirmation that says how much goes.
- The points, segments and pauses after that moment are deleted from the phone for good. Draf keeps no copy and offers no undo.
- The trimmed activity is the original from then on: for the statistics, shared images, GPX files, exports and the cloud backup.
- An encrypted cloud backup that has the activity gets the trimmed version in place of the old one, as after editing.
- Exports that were made earlier do not change. They still contain the whole recording.
- Draf itself never trims a recording. Only the runner does.

## Alternatives

- **Keep the original and store only the new end:** can be undone and fits ADR 003. But every backup must then hold the original and the new end,
  every reader of points must respect it, and the part that the runner wanted gone is still there. The owner chose permanent deletion.
- **Hide the end only in shared images:** exists already, but the statistics stay wrong.

## Consequences

- A wrong choice cannot be undone. The only way back is an export from before: delete the activity, and then restore that export.
- The deleted places are no longer on the phone or, after the next successful upload, in the cloud backup.
- Two phones can use one backup without sync (ADR 010). Another phone that already has the activity keeps the whole recording.
- Trimming the start, or cutting out a part, is not covered by this decision.

## Supersession

This ADR limits "the full original of every run" in ADR 003 to what the runner did not trim. The rest of ADR 003 stays.

## Sources

- The owner's answers in the interview of 2026-12-30.
