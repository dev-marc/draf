# Plan: Images with activities

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/images.ts` | Limits, the crop and dragging |
| `src/app/src/core/backup.ts` | Images in the export, and restoring them |
| `src/app/src/core/imageStyle.ts`, `imageLayout.ts`, `sharing/choices.ts` | The fifth style, and an activity without GPS points |
| `src/app/src/data/sqlRunStore.ts` | A new schema version with the tables `run_images` and `restoring_images` |
| `src/app/src/platform/images.ts`, `backupFiles.ts` | The photo picker, the smaller copy, the files and cleaning up; images in the zip |
| `src/app/src/ui/` | `ImagesField` in the edit window, `Images` on the activity page, `PhotoCrop` and `ImageScreen` for sharing, the message about the cloud backup |
| `src/app/app.config.ts` | Blocks the permissions of the new package |
| `src/store/`, `src/store-images/`, `src/site/`, `.docs/designs/` | Release notes, description, store images, privacy page, build contract |

## Steps

1. Rules, storage and export, with tests.
2. Edit window, activity page and sharing, with tests.
3. Store, privacy page and documentation.
4. Compare the built screens with the mockups.

## Risks

- **Images in the cloud backup:** they are not part of the data of a run, so nothing that uploads a run can see them. A test compares the uploaded text.
- **Location in a photo:** Draf only keeps a copy made from the pixels. The copies of the photo picker, which still have it, are deleted right after use and
  at each start.
- **Losing images:** the database changes first and the files after that. Files are only deleted when no activity has them.
- **Large photos:** the photo is made smaller while it is read, and one at a time.
- **Swiping over the map:** MapLibre keeps every touch while its map can be dragged, so that is off when there are images.
- **An image that does not match the preview:** each shared image belongs to one crop. After dragging, the share button waits for the new image.

## Choices during the build

- When only images change, the activity is not uploaded to the cloud backup again, because nothing about them is in there.
- A short, wide image can only be dragged to the side. The page then still scrolls when the finger goes up or down.
- An activity without GPS points shares only its total time, without a pace.
- After restoring, the page also says how many activities got their images back, and how many images were damaged.

## Verification

Unit, storage and interface tests, the tests of the scripts and website, the store images, the permissions that Expo puts in the manifest, and the built
screens drawn in a browser next to the mockups. Not on a phone: see the pull request.

## Check

`reviewer` and `tester`: a new feature that stores data, changes the export and touches privacy.

## Result

Built as in the intent and the mockups. The first check of `reviewer` and `tester` found a wrong title and dots after removing all images and adding others,
a copy that could be cut off by full storage without a message, and behaviour that no test noticed, such as the hidden start and finish in Photo. After one
round of fixes both approved. The reviewer also approved the merge with the new type, the password manager and the tiles of the activity page.

Pull request: https://github.com/dev-marc/draf/pull/40
