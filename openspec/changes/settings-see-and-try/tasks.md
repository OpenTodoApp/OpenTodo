# Tasks

## 0. Choice

- [x] 0.1 The maintainer chooses a direction from the clickable prototypes: "A + Try something new from B" (2026-12-28).
- [x] 0.2 Proposal stories `Proposals/settings-see-and-try` and their shots (`make proposal-shots NAME=settings-see-and-try`); design-decisions rows added.

## 1. Shared pieces

- [x] 1.1 `PageHeader` scope chip and the `This device` row tag; verified by the Settings stories and a unit test of the chip's text per scope.
- [x] 1.2 Previews built from the app's components: Appearance (`AppearancePreview`, `SettingsWithPreview`), Reminders (`RemindersPreview`), Today (`TodayPreview`) and Maps (`MapsPreview`: the app's own map, above the map choices because Defaults holds other panels too); stories with baselines at 1280 and 390, light and dark.
- [x] 1.3 Choice cards with Try it (`RadioGroup` card look + field + result line); unit tests for success, failure and "Put back" (`places.test.tsx`).
- [ ] 1.4 Copy: descriptions removed outside Features, renamed rows, sample lines for Try something new, in every locale; `npm run i18n-check` and the copy lint pass, with the new "no description outside Features" check. Lines done: `lineShown` in `settingsCopy.ts` keeps a line on the page only on Features and About, when it changes with state, or where it says what a choice costs or where data goes (`SHOWN_LINES`, checked by the copy lint); the rest stay in the table for search, and a card's line still leads a page it is alone on. Lines written in place (`description=` with its own text) and renamed rows are left.

## 2. Pages, one PR each, with before/after shots at 1280 and 390 px, light and dark

- [x] 2.1 Appearance: Colours, Lists, Feel on one page with the preview; the sidebar and task details as the Layout detail view; Background picture keeps room for the ready-made pictures of the backgrounds change.
- [ ] 2.2 Today (`today`, new) with the preview; legacy `general/start` → `today`; Tasks (`general`) on one page. Today done (`TodaySettingsPage`, `TodayPreview`: briefing, daily focus, day parts, Waiting for a slot, Done today; the daily focus moved from Account → Profile; `general/start` → `today`); Tasks (`general`) is one page too: Priorities, Completing tasks and Keyboard (rows tagged This device) as its groups; `general/priorities` and `general/keyboard` open it at their group.
- [x] 2.3 Reminders (`notifications`) on one page with the preview (`RemindersPreview`: two sample tasks and what each default rings); push, channels and weekly digest as detail views under How they reach you.
- [x] 2.4 Server maps and speech as provider choices with Try it; the map preview. Maps done (`MapsServerPanel`: OpenFreeMap or your own style; Photon, your own Photon or Geoapify; Test saves then loads the style or runs a sample search, with Put back on failure). Speech already tests a draft. The map preview shows the sample place, or the first place a Test search found, on the style in effect, and loads again when the style changes.
- [ ] 2.5 Capture done (quick add is the page; voice, browser and email are detail views under Other ways in). Account done (the profile is the page; security, language and region, and invitations are detail views under More). Integrations done (calendars are the page; issues, webhooks, your apps, links and tokens are detail views under More). AI keeps its overview of three different things (assistant, AI apps, agent accounts); People and Server keep theirs, because their first page depends on who you are (owner, admin, hosted). Workspaces and Data are one page already.
- [x] 2.6 Settings home "Try something new" and the phone page list's cards; tests for owner, member, offline and all-on.

## 3. Navigation and addresses

- [ ] 3.1 `settingsSections.ts`: the five groups and 13 pages; the pane lists no detail views; breadcrumb for detail views. Five groups done (You, Your day, Extras, Together and connected, This server); the 13 pages wait for 2.5.
- [ ] 3.2 Legacy table and anchors for every old sub-page address; one test per row.
- [ ] 3.3 Search index regenerated; help screen ids kept; `docs/settings*.md` updated; `make docs` and `make docs-check`.
- [ ] 3.4 `node scripts/ux-audit/settings-heights.mjs`: no page over 1.5 screens.

## 4. Release

- [ ] 4.1 `make check` green; changelog fragment `changelog.d/Changed/settings-see-and-try.md`; the proposal story is deleted and the change archived.
