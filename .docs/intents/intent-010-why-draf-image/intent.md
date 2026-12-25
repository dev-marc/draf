# Intent: Add a runner photo beside "Why Draf"

- **ID:** intent-010
- **Status:** approved
- **Date:** 2026-12-25
- **Approved by:** @avans-marc
- **Approval date:** 2026-12-25
- **Relevant ADRs:** [ADR 004](../../adr/adr-004-github-pages-project-site.md)

## Problem

The "Why Draf" section is text-only. The page would communicate Draf's running story more
clearly with a real runner image beside the explanation.

## Desired outcome

Visitors see the attached runner photo in a circle beside the "Why Draf" text on desktop.
On phones, the circle appears above the text so the image stays readable without squeezing
the copy.

## Affected users and systems

- Visitors to the project website.
- `src/site/index.html` and `src/site/site.css`.
- A new image asset under `src/site/`.
- No app, API, build, analytics or privacy behavior changes.

## Constraints

- Keep the existing project page colours, fonts and English copy.
- The photo is placed to the left of the text on desktop and stacked above it on mobile.
- The desktop image is 320px wide and circular. The mobile image is no larger than 280px
  wide and remains circular.
- The image uses a centered cover crop with no extra zoom.
- The change needs no dependencies or scripts.

## Decisions

- The image is displayed as a decorative companion to the "Why Draf" section. The existing
  text remains the accessible source of the section's meaning.
- The attached original photo will be stored in `src/site/` and used by the static page.
- The text and image maintain the existing two-column desktop layout and single-column
  mobile layout.
- The heading remains `Why Draf` and its copy does not change.

## Exclusions

- Replacing or editing the photo content.
- Adding Dutch text or a different image source.
- Changing any other section or page behavior.
- Adding image captions or links.

## Mockups

[Desktop and mobile section](designs/index.html).

- Desktop: circular image on the left, text on the right.
- Mobile: circular image above the heading and text.
- The mockup uses the attached runner photo with a centered cover crop.

## Acceptance criteria

1. The attached runner photo appears beside "Why Draf" on desktop and above it on mobile.
2. The photo is clipped to a circle and uses a centered cover crop with no explicit zoom.
3. The desktop section has no horizontal overflow and the mobile section has no sideways
   scrolling at 320px wide.
4. The existing heading and copy are unchanged.
5. The page loads the image locally and continues to use no scripts or third-party assets.

## Risks

- A photo with a portrait aspect ratio may lose edge detail when cropped to a circle. The
  existing centered cover crop keeps the runner visible and avoids over-zooming.

## Open questions

None.
