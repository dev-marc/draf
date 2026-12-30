# ADR 020: Images of activities stay off the server

- **Status:** Proposed
- **Decision date:** Not decided yet
- **Record date:** 2026-12-30

## Context

Draf 1.4.1 lets a runner add images to an activity. [ADR 003](adr-003-phone-first-storage.md) and
[ADR 010](adr-010-cloud-backup-with-one-password.md) say that each finished run goes to the encrypted cloud backup. With images in it, Draf's
server would hold images that nobody but the runner can see or check. The owner fears that someone uses this to store illegal images, such as
sexual images of children. There are no accounts, and anyone with the password of a backup can restore it.

## Decision

- Images of activities are stored on the phone only, as smaller copies in the private storage of the app.
- An export contains them, with the same optional password as the rest ([ADR 009](adr-009-optional-backup-password.md)).
- The cloud backup does not contain them, and nothing about them: also not how many there are. The rest of the activity goes to the cloud backup as before.
- The app says so where a runner adds images and on the page of the cloud backup. The privacy page says it too.
- Images are at most 1600 pixels on the longest side, and at most five per activity. This keeps exports small, and leaves the choice for
  another kind of backup open.
- Images on a server, in any form, need a new ADR.

## Alternatives

- **Images in the encrypted cloud backup:** the runner would lose nothing with a new phone. But the owner would host images without being able to
  check them, and would need at least terms, a place for reports and a way to block one backup.
- **Only for runners with an invitation:** fits the small group of now, but needs codes and their administration.
- **A backup in the runner's own storage, such as Google Drive:** nothing would be on Draf's server. It needs sign-in and upkeep per provider, which
  ADR 003 did not choose. It stays possible later.
- **Checking images on the phone before the upload:** can be avoided, and does not fit an app about privacy.

## Consequences

- A runner who loses the phone and has only the cloud backup loses the images. Only an export brings them back.
- Exports become larger: by estimate up to about 2.5 MB for an activity with five images.
- The server still cannot tell whether an encrypted file is really an activity. Someone who makes their own uploads could put other data in it, within
  the limits of ADR 010. This decision does not change that existing risk.

## Supersession

This ADR limits "each finished run" in the cloud backup of ADR 003 and ADR 010 to the activity without its images. The rest of both stays.

## Sources

- The owner's answers in the interview of 2026-12-30.
