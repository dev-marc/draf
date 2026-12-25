# Intent: An attractive preview for shared links

- **ID:** intent-020
- **Status:** approved
- **Date:** 2026-12-25
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-25
- **Relevant ADRs:** [ADR 008](../../adr/adr-008-shared-runs-on-azure.md),
  [ADR 003](../../adr/adr-003-phone-first-storage.md)

## Problem

When a runner sends a shared link, chat apps and social media have only a general title and one
line of text to show, without an image. That gives people little reason to open the run.

## Desired outcome

A shared link shows an attractive preview that invites people to open it, without any personal data.

## Affected users and systems

- Runners who share a link, and the people who receive it.
- The page of `share.draf.run`: its HTML and one new image. The app, the API and the encryption
  do not change.

## Decisions

- **One preview for every run.** The key of a run is in the part of the link after `#`, which is
  not sent to the server. The preview therefore cannot show anything about the run, and stays the
  same for everyone.
- **Image:** 1200 × 630 pixels, in the dark and lime style of Draf, with a made-up route on made-up
  streets. It has no figures, real map or photo. The owner does not want the photo of the runner
  from `draf.run` in it.
- **Text,** in English only, because a preview does not know the language of the reader:

  | Where | Text |
  |---|---|
  | Image, large | Check out my run |
  | Image, small | Draf / Shared with Draf, the privacy-first run tracking app |
  | Title | Check out my run |
  | Description | See the route, pace and splits. This link works for 7 days. |

- The title in the browser tab stays "A run shared with Draf".
- The description also mentions the route for the rare run that is shared without a map.
- **No `og:url` tag.** Some services may open that address instead of the shared link. The part
  after `#` would then be lost and the run would not open.
- Search engines are still asked not to index the page.
- The image is a file in the repository, with its editable HTML source. It is at most 300 KB, to
  suit chat apps.
- No architecture decision, new dependency or extra cost.

## Exclusions

- A preview with the route or figures of the run itself.
- A preview for `draf.run` or the privacy page.
- Changes to the message that the app shares.

## Mockups

[The image and how it can look in a chat](designs/share-preview.html). Apps decide their own layout
and may crop the image.

## Acceptance criteria

1. The published HTML of the shared page has the title, description, image, image size and image
   description for previews, without running JavaScript. It also asks for a large image.
2. The address of the image is complete (`https://share.draf.run/…`) and the build contains that
   image, as a PNG of 1200 × 630 pixels and at most 300 KB.
3. The preview contains nothing about a run, runner or link, and there is no `og:url` tag.
4. The tab title and the request not to index the page are unchanged.
5. The image matches the mockup.
6. After publishing, a new shared link shows the preview in a chat app and still opens the run. The
   owner checks this. Links that were sent before may keep their old preview.

## Open questions

None.
