# Intent: Edit an activity in a full-screen view, in version 1.4.2

- **ID:** intent-046
- **Status:** approved
- **Date:** 2026-12-30
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-30
- **Relevant ADRs:** [ADR 016](../../adr/adr-016-one-branch-per-version.md). No new ADR.
- **Mockups:** [app](designs/app.html)

## Problem

Editing an activity happens in a window over the page. With the gear, labels and images of version 1.4.1 it has many fields, in
little space. Save and Cancel are below all of them, so the runner has to scroll to the end to save.

## Desired outcome

Editing fills the screen, and the runner can save at any moment without scrolling.

## Affected users and systems

- Everyone who edits an activity in the app.

## Decisions

- **View:** the pencil on the page of an activity opens a full-screen view instead of a window, with the same fields.
- **Order:** type, name, description, gear, labels, images.
- **Footer:** Cancel (left) and Save (right) stand side by side in a footer that always stays visible. The title and fields scroll above it.
- **Keyboard:** the footer stays above the keyboard.
- **Saving fails:** the message stands in the footer, above the buttons.
- **Leaving:** Cancel and the back button or gesture of Android close the view without saving and without a question, as now.
  After saving or cancelling, the runner is back on the page of the activity.
- No new dependencies, costs, texts or changes to stored data.

## Exclusions

- The windows to add or change gear, to choose gear and to delete something.
- A warning about changes that are not saved.

## Acceptance criteria

- [ ] The pencil opens a view that fills the screen, with type, name, description, gear, labels and images, in that order.
- [ ] Cancel and Save are visible at the top and at the end of the fields, and while the keyboard is open.
- [ ] Save stores all changes and returns to the activity, which shows them.
- [ ] Cancel and the back button of Android store nothing and return to the activity, also when images were added.
- [ ] Back returns to the activity, not to the list. A second back closes the activity.
- [ ] When saving fails, the message is visible without scrolling, and nothing that was typed is lost.
- [ ] While images are being added, Save cannot be used, as now.
- [ ] With large text, both buttons stay readable and usable.

## Open questions

None.
