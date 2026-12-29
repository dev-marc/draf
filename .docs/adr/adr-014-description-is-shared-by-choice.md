# ADR 014: The runner chooses whether the description is shared

- **Status:** Accepted, only for images since [ADR 017](adr-017-cloud-api-without-shared-runs.md)
- **Decision date:** 2026-12-28
- **Record date:** 2026-12-28

## Context

Draf 1.3.6 gives an activity a description of at most 500 characters. The owner wants runners to be able to share it, on at first.
[ADR 012](adr-012-runner-chooses-what-is-shared.md) names eight switches and says which are on at first. The description is not one of
them. It is free text, so it can contain more personal things than the other parts, such as the names of others or a place.

## Decision

- The description gets its own, ninth switch. It is **on at first**, applies to both the image and the link, and is remembered for the
  next activity.
- The switch is only shown when the activity has a description.
- The link has the whole description. The image has at most four lines of it, with dots when there is more.
- When the switch is off, the description is not in the link, not even encrypted.
- The version of the encrypted data stays the same, because the description is an optional field.
- A link keeps the description it had when it was made.
- A downloaded GPX file always contains the description, like the name. The switch does not apply to it.

## Alternatives

- **Off at first:** protects runners who do not look at the switches. The owner chose on, as for the name.
- **Only in the link:** the image has little space. The owner wants it in both.
- **One switch for name and description:** simpler, but a runner may want to share the name and not the story.

## Consequences

- A runner who writes something private in a description shares it, unless they turn the switch off. The share screen lists the
  description as one of the shared parts, and the privacy page says that it is on at first.
- Anyone who gets a GPX file can read the description.
- An image can be spread and kept by anyone, with the description in it.
- Our server still cannot read a shared activity.

## Supersession

This ADR adds one switch to the eight of ADR 012, which otherwise stays in force. ADR 013 does not change.

## Sources

- The owner's answers in the interview of 2026-12-28.
