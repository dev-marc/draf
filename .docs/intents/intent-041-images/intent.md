# Intent: Images with an activity, in version 1.4.1

- **ID:** intent-041 (approved as intent-039; that number was also given to [the details of an activity](../intent-039-activity-details/intent.md))
- **Status:** approved
- **Date:** 2026-12-30
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-30
- **Relevant ADRs:** new: [ADR 020](../../adr/adr-020-images-stay-off-the-server.md). Also [ADR 003](../../adr/adr-003-phone-first-storage.md),
  [ADR 009](../../adr/adr-009-optional-backup-password.md), [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md),
  [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md) and [ADR 016](../../adr/adr-016-one-branch-per-version.md)
- **Mockups:** [editing, activity page, shared image and cloud backup](designs/app.html)

## Problem

Runners take photos on the way, but cannot keep them with the activity or use them in the image that they share.

## Desired outcome

An activity can have images. The runner swipes through them in the place of the map, and can share one with the route drawn over it.

## Affected users and systems

- Everyone who adds images, shares an image, or makes or restores an export.
- The storage of the app, the edit window, the activity page, the image view, the export, the page of the cloud backup, the privacy page, release notes,
  store images and documentation.
- The API and what the cloud backup contains do not change.

## Decisions

### Adding and removing

- An activity has at most 5 images. They come from the photo picker of Android, so Draf only sees the chosen images and asks for no permission.
- Draf keeps its own copy as JPEG, at most 1600 pixels on the longest side. A smaller image is not made larger. The copy has no hidden data of the
  original, such as the place, and is upright.
- Adding and removing is done in the edit window, below the description. Nothing changes until Save.
- If an image cannot be read, or the storage is full, the runner sees a message. The activity itself is not affected.
- Removing an image, or deleting the activity, deletes only the copy in Draf. The original in the gallery stays.

### Looking

- On the activity page, the runner swipes in the place of the map: first the map, then the images in the order in which they were added. Dots show
  the position.
- The whole image is shown, with space at the sides or above and below where needed.
- With images, one finger swipes, so the map can then only be zoomed with two fingers, not dragged with one. Without images, nothing changes.
- Without a route, the message about the missing route comes first, and then the images.

### Sharing

- The dropdown gets a fifth style, Photo ("Foto"), with the layout of Map and the image in the place of the map. It is only in the list when the
  activity has images.
- Below the dropdown are small versions of the images. The first one is chosen at first.
- The image fills its space, cropped in the middle at first. The runner drags it in the preview to change the crop. It never leaves an empty edge, and
  the route stays where it is.
- The line is lime with a dark edge, so that it stands out on light and dark images. It is always there when there is a route. "Hide start and finish"
  applies as in the other styles.
- Without a route, or with one that is too short, the image is there without a line.
- There is no switch for the map, and no contact with OpenStreetMap.
- Draf remembers the style, but not the chosen image and crop. An activity without images then opens in Map, and the next one with images in Photo again.
- The line at the bottom becomes, in every style, "Recorded with Draf: the privacy-first activity tracker" and "Vastgelegd met Draf: de privacy-first
  activity tracker". The logo and `draf.run` stay. The same sentence on the website does not change.

### Export and cloud backup

- An export contains the images. Older versions of Draf can still restore the activities in it, without the images.
- Restoring also adds images to an activity that is already on the phone, but only if it has none. Nothing else of that activity changes. A runner who
  removed all images gets them back this way.
- A damaged image does not stop the rest of its activity from being restored.
- After adding images, an activity counts as not yet in an export.
- Images are not in the cloud backup. The message "Afbeeldingen zitten niet in je versleutelde cloudback-up. Maak een export om ze te bewaren." ("Images are
  not in your encrypted cloud backup. Make an export to keep them.") is in the edit window when the backup is on, and always on the page of the cloud
  backup. The privacy page says it too.

### In general

- New packages: `expo-image-picker` and `expo-image-manipulator`, both from Expo and under the MIT licence. The permissions for the camera and microphone that
  the first one adds are blocked. No costs.
- This is built after the styles of intent-036 (pull request 36) are in `v1.4.1/main`.

## Out of scope

- Taking a photo in Draf, video, and images in GPX files.
- Zooming, rotating and changing the order of images, and an image on the full screen.
- Images on a server.

## Acceptance criteria

1. A runner can add images up to a total of 5, and remove them. After Cancel, nothing has changed. After a restart, the images are still there.
2. A stored image is at most 1600 pixels on the longest side, upright and without the location of the original.
3. The app has no permission for the camera, microphone or photos.
4. The activity page shows the map and then the images in order. Without images, it is the same as before.
5. Photo is only in the dropdown when the activity has images. Another image and another crop appear in the shared image as in the preview.
6. Dragging never leaves an empty edge, also with a very wide or very tall image, and does not move the route.
7. Photo makes no request to OpenStreetMap, and with "Hide start and finish" on it contains no hidden part of the route.
8. Everything on, with the longest texts of intent-036, fits without overlap in both languages. This includes the new line at the bottom, in every style.
9. An export restored on an empty phone gives back the same images, with and without a password. An activity on the phone without images gets them,
   and one with images keeps its own.
10. A test shows that nothing about images is in the data for the cloud backup.
11. The message about the cloud backup is in the places above, in English and Dutch.
12. Deleting an activity or image also deletes the copy. If the app closes halfway, no copies stay behind and no saved image is lost.
13. A screen reader can add and remove images, go through them, and choose one for sharing. Changing the crop needs dragging; the middle is used without it.
14. The store images show the changed screens.

The photo picker, the feel of swiping and dragging, and sharing to other apps can only be checked by the owner on a phone.

## Open questions

None.
