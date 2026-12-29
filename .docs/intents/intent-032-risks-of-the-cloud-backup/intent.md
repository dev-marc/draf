# Intent: Accept the risks before the cloud backup starts

- **ID:** intent-032
- **Status:** approved
- **Date:** 2026-12-29
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-29
- **Relevant ADRs:** [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md)

## Problem

The cloud backup is a sensitive function. Before someone turns it on, Draf does not say what can go wrong, and the title "Your activities, safe
online" promises more than anyone can keep.

## Desired outcome

People choose the cloud backup knowing its risks, and confirm that they accept them.

## Affected users and systems

Everyone who sets up or restores a cloud backup in the app. The server, the encryption and the stored files do not change.

## Decisions

- **New view "Before you start",** after "Set up backup" and after "Restore backup". It names three risks: hacking, loss and the password.
- **One box to tick:** "I understand that Draf is free, and I accept the risks of keeping an online copy of my data." It is off each time the view
  opens. **Continue** works only when it is ticked.
- **When:** if the backup is off, or was turned off on another phone. Not for a new password of a backup that is on, or when a phone asks for the
  password again.
- **Backups that are already on** keep working without this question.
- **Title:** "Your activities, safe online" becomes "An encrypted copy online".
- **Nothing is stored about the tick,** on the phone or the server. A backup cannot be turned on without it.
- **Version:** part of 1.3.8. No new packages and no costs.

## Out of scope

- A page with terms on draf.run.
- Changes to the security of the server or the encryption.

The box shows that people were informed and chose this. It does not take away the duties of the owner under privacy law, and is not legal advice.

## Mockups

[app.html](designs/app.html), in English and Dutch on the smallest phone.

## Acceptance criteria

1. Without the tick, nobody can get to the new password or to restoring, and nothing is sent to the server.
2. After the tick, setting up and restoring work as before.
3. Going back returns to the page of the backup, and the box is off again the next time.
4. A backup that is on, a new password for it, and entering the password again work without this view.
5. The view fits on 360 × 640 in both languages, and a screen reader says that it is a box and whether it is ticked.

## Open questions

None.
