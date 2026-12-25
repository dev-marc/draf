# Intent: A page that explains how to install Draf

- **ID:** intent-013
- **Status:** approved
- **Date:** 2026-12-25
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-25
- **Relevant ADRs:** [ADR 004](../../adr/adr-004-github-pages-project-site.md),
  [ADR 005](../../adr/adr-005-build-and-sign-in-github-actions.md)

## Problem

Draf is not in Google Play, so Android asks extra questions or blocks the installation. The
website has three short steps for this. They do not cover Samsung's Auto Blocker, which stops
the installation, or Google's coming rules for apps from unverified developers.

## Desired outcome

A runner who has never installed an app from outside Google Play can install Draf with one
page, knows which steps apply to their phone, and does not change settings they do not need to.

## Affected users and systems

- Runners who install or update Draf.
- The website, its build script and checks, and the README. The app does not change.

## Facts

Checked on 2026-12-25; see [Sources](#sources).

- Google's block on unregistered apps started on 30 September 2026 in Brazil, Indonesia,
  Singapore and Thailand. It covers only participating app stores, not files downloaded from a
  website. Google plans to expand verification worldwide in "2027 and beyond". No date for the
  Netherlands or the EU was found.
- Once the rule covers Draf, installing and updating needs Google's advanced flow or ADB. The
  flow has a restart and a one-time wait of 24 hours. It can be enabled for 7 days or
  indefinitely. Developer options may be turned off afterwards.
- Google describes the flow only in general terms. The exact menu names come from a news site.
- Samsung's Auto Blocker blocks installing and updating apps from outside Galaxy Store and
  Google Play. It is on by default on phones released with One UI 6.1.1.

## Decisions

### Developer registration

- Draf stays unregistered with Google and out of Google Play. This change does not alter that.

### The new page

- `install.html` explains, in this order: the normal route, Samsung's Auto Blocker, and the
  advanced flow. The last one says that most people do not need it now.
- Numbered text steps with the setting names in bold, and links at the top to each route. No
  pictures of settings screens, because these differ per phone and would soon be wrong.
- It advises people to download Draf only from this website or GitHub, and to turn Auto Blocker
  back on and withdraw the browser's permission after installing.
- It explains the permissions Draf asks for at the first start.
- It explains updating: install the new version over the old one; the same blocks can apply
  again. It repeats the warning not to uninstall Draf without a backup.
- It says that menu names can differ per phone, shows when the steps were last checked, and
  links to the help pages of Google and Samsung.
- It has its own download button for the latest version.

### Home page and README

- The three steps leave the home page. A link "How to install Draf" replaces them under the
  download button. The same link is under the button at the top of the page.
- The version, supported phones, updates, backup warning, checksum and signing key check stay
  on the home page. The new page links to the checksum.
- The README's Install section links to the new page.

### Style, dependencies and costs

- English only, in the look of the current site. No scripts, cookies or requests to other
  sites. No new packages and no costs.

## Exclusions

- Changes to the app, a Dutch version of the site, and installing with ADB.
- Registering as a developer with Google, Google Play and other app stores.

## Mockups

[The new page](designs/install.html) and [the changed home page](designs/index.html), with a
made-up checksum.

## Acceptance criteria

1. Both pages match the mockups and are fully in English.
2. The install steps are only on `install.html`. The home page and README link to it.
3. Both download buttons on the home page and the one on the new page download the same latest
   version. A new release updates both pages without a commit.
4. The automatic website checks cover both pages: no scripts or embeds, nothing loaded from
   other hosts, and all links between and within the pages have a target.
5. The published page has no unfilled placeholders. A broken placeholder stops publishing.
6. There is no sideways scrolling at 320 pixels wide. Everything works with a keyboard, and
   text contrast meets WCAG AA.
7. The steps agree with the sources below, and the page does not say that the advanced flow is
   needed now.

## Manual test by the owner

Follow the normal route once on your own phone, installing over the current app. Do not
uninstall Draf for this. The Samsung and advanced flow steps cannot be tested by the agent; the
pull request says so.

## Risks

- **The steps can become outdated.** Google's rules are expected to expand from 2027. The date
  on the page shows how old the steps are; someone has to check them again.
- **People change security settings for Draf.** The page tells them how to change them back.

## Open questions

None.

## Sources

- The owner's answers in the interview of 2026-12-25.
- Google: [developer verification](https://developer.android.com/developer-verification),
  [FAQ](https://developer.android.com/developer-verification/guides/faq) and
  [how the advanced flow works](https://android-developers.googleblog.com/2026/03/android-developer-verification.html).
- Samsung: [Auto Blocker](https://www.samsung.com/uk/support/mobile-devices/protect-your-galaxy-device-with-the-new-auto-blocker-feature/).
- Android Authority, for menu names only:
  [the advanced flow](https://www.androidauthority.com/how-to-bypass-android-developer-verification-sideloading-rules-3718002/).
