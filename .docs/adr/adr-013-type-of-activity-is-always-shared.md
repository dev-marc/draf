# ADR 013: The type of activity is always shared

- **Status:** Accepted, only for images since [ADR 017](adr-017-cloud-api-without-shared-runs.md)
- **Decision date:** 2026-12-28
- **Record date:** 2026-12-28

## Context

Draf becomes an activity tracker with five types: road running, trailrunning, walking, cycling and mountainbiking.
[ADR 012](adr-012-runner-chooses-what-is-shared.md) says that the runner chooses with eight switches what a shared image and
link contain, and that what is off is not in the link.

The owner wants every shared activity to show the icon of its type. The page of a shared link also needs the type, to know
whether to show min/km or km/h.

## Decision

- A shared image always shows the icon of the type. A shared link always contains the type, and its page shows the icon and
  the name of the type.
- There is no switch for it. The share screen and the privacy page say that the type is always shared.
- The eight switches and all other rules of ADR 012 stay. What is off is still not in the link.
- The type is encrypted with the rest of the shared activity. Our server cannot read it.
- A link keeps the type it had when it was made. Links from before Draf 1.3 have no type: their page shows no icon and keeps
  min/km.

## Alternatives

- **A ninth switch:** fits ADR 012 better, but the owner wants the icon to always be there. Without the type, the page would
  also not know which unit to use.
- **Only in the image:** the image and the link would then no longer show the same.
- **Guess the type from the speed:** often wrong, and it reveals just as much.

## Consequences

- Everyone who sees a shared activity knows what kind it was, also when the name and all other optional parts are off.
- The type alone says little about a place or person. In most cases the distance and speed already suggest it.
- Someone who does not want to share the type cannot share that activity with Draf.

## Supersession

This ADR adds one exception to ADR 012, which otherwise stays in force.

## Sources

- The owner's answers in the interview of 2026-12-28.
