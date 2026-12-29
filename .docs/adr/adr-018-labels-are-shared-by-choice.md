# ADR 018: The runner chooses whether labels are shared

- **Status:** Accepted
- **Decision date:** 2026-12-29
- **Record date:** 2026-12-29

## Context

Draf 1.4.1 gives an activity at most three labels, such as "Race", that the runner can also make up. The owner wants them to be
shareable. [ADR 012](adr-012-runner-chooses-what-is-shared.md) and [ADR 014](adr-014-description-is-shared-by-choice.md) name nine
switches for what a shared image contains. Labels are not one of them. Like a name, a label is free text and can say something personal.

## Decision

- Labels get their own, tenth switch. It is **on at first** and is remembered for the next activity.
- There is one switch for all labels of the activity. It is only shown when the activity has labels.
- When the switch is off, the labels are not in the image.
- An export, the cloud backup and a GPX file always contain the labels, like the name and description. The switch does not apply to them.
- In a GPX file the labels are in the standard field `keywords`.

## Alternatives

- **Off at first:** protects runners who do not look at the switches. The owner chose on, as for the name and description.
- **A switch for each label:** more control, but up to three more switches on a long screen.
- **Not in GPX files:** reveals less, but then a GPX file misses one of the things that the runner filled in.

## Consequences

- A runner with a private label shares it, unless they turn the switch off. The privacy page says that it is on at first.
- Anyone who gets a GPX file can read the labels.
- The cloud backup is encrypted, so our server cannot read them.

## Supersession

This ADR adds one switch to those of ADR 012 and ADR 014, which otherwise stay in force. ADR 013 does not change.

## Sources

- The owner's answers in the interview of 2026-12-29.
- [GPX 1.1 schema](https://www.topografix.com/GPX/1/1/), type `metadataType`.
