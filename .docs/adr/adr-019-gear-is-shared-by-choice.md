# ADR 019: The runner chooses whether gear is shared

- **Status:** Accepted
- **Decision date:** 2026-12-29
- **Record date:** 2026-12-29

## Context

Draf 1.4.1 lets a runner link one piece of gear to an activity, such as shoes or a road bike. The owner wants it on the shared image.
[ADR 012](adr-012-runner-chooses-what-is-shared.md) and [ADR 014](adr-014-description-is-shared-by-choice.md) name nine switches for
what a shared image contains, and gear is not one of them. The runner adds gear with a kind, a starting distance
and, if they want, a name. The name is free text.

## Decision

- Gear gets its own switch. It is **on at first** and is remembered for the next activity.
- The switch is only shown when the activity has gear. Without gear there is no switch.
- When the switch is on, the image has the icon and the name of the gear, or the kind if it has no name. When it is off, neither is in the image.
- The kilometres and the starting distance of gear are never in an image or a GPX file.
- An export and the cloud backup always contain the gear of an activity: kind, name, starting distance and whether it is hidden. A GPX
  file always contains the name, or the kind without a name. The switch does not apply to any of them.
- GPX 1.1 has no field for gear. It goes in the standard field `keywords`. A kind is in the language of the app, and a name as the runner typed it.

## Alternatives

- **Always shared, like the type in [ADR 013](adr-013-type-of-activity-is-always-shared.md):** no switch, but the runner could then not
  leave it out.
- **Off at first:** shares less by default. The owner chose on.
- **An extension in the GPX file:** more precise, but other apps would not know it.

## Consequences

- A runner shares the gear, with a name that can say something personal, unless they turn the switch off. The privacy page says that it is on at first.
- Anyone who gets a GPX file can read the name or kind of the gear.
- The cloud backup is encrypted, so our server cannot read it.
- Labels ([ADR 018](adr-018-labels-are-shared-by-choice.md)) use `keywords` too. The field has the labels and then the gear, separated by commas.

## Supersession

This ADR adds one switch to those of ADR 012 and ADR 014, which otherwise stay in force. ADR 013 does not change.

## Sources

- The owner's answers in the interview of 2026-12-29.
- [GPX 1.1 schema](https://www.topografix.com/GPX/1/1/), type `metadataType`.
