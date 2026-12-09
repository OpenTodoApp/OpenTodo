# Proposal

## Why

Two things in the new Settings (change `settings-rethink`, pull request 2714) feel wrong on a computer, reported by the maintainer on 2026-12-08:

- **"Settings" in the breadcrumb does not go to the Settings home.** It opens the first section (Account), as it did before the home existed. Everywhere else, the first crumb is the level above.
- **Changing section slides the whole page sideways.** The page transitions treat Settings, a section and a sub-page as deeper pages (depth 1, 2 and 3), so from 1024 px choosing another section in the pane slides the content area by 30% with a fade, and the pane slides with it although it is the same pane. Moving sideways in a list that stays on screen is not going deeper: Linear and Apple's System Settings change the page in place.

## What Changes

- From 1024 px, the breadcrumb's "Settings" link opens the Settings home at `/settings`.
- From 1024 px, a change between the Settings home, a section and a sub-page applies at once. Opening Settings from another screen and leaving it still slide. Below 1024 px, where each level is its own page with Back, nothing changes: each level slides in as a deeper page.

Nothing is written, so offline behaviour and sync are unaffected.

Out of scope: the transitions of every other screen, the phone Settings, the pane's contents and order, the home's cards.

Advances the ROADMAP section "UX polish (2026-11 feedback)".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `settings-navigation`: "Section page layout": the breadcrumb's "Settings" opens the Settings home.
- `web-app`: "Page changes move with a direction": from 1024 px, moves inside Settings change at once.

## Impact

`web/src/app/SettingsView.tsx` (the crumb's target), `web/src/app/pageTransition.ts` (the direction of a route change inside Settings at the two-column width), their tests.
