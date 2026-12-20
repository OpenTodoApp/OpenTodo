# Proposal

## Why

On a phone, Today always opens with its cards (Up next, Done today and Late), and once they scroll away a small ring stays in the bar. Someone who uses Today as a plain list has no way to turn them off, and on a small screen they take a lot of room (GitHub issue #2628).

## What Changes

- **Cards: Show or Hide.** Today's Display options on a phone gain **Cards**, Show by default. Hide leaves out the cards and the bar's ring; the list starts under the title and the briefing.
- **A choice of this device.** It is stored on the device, like Colour by, not in the synced preferences: a synced choice would need a new op field for a phone-only part of the screen.
- **The Android app's native Today follows it**: with Cards hidden it shows no tiles.

Unchanged: what the cards count and do when shown, the desktop Today, Upcoming's week, and Reset (which puts back the list's synced options only).

Out of scope: a synced preference, hiding single cards, and an option on a computer, where Today has no cards.

Advances the ROADMAP item "UX polish (2026-11 feedback)".

## Capabilities

### Modified Capabilities

- `phone-ui`: "Today at a glance": the cards can be hidden on the device.

## Impact

- `web/src/lib/listDisplay.ts` (the device key), `useListModel.ts`, `useListDisplay.tsx`, `DisplayPanel.tsx`, `DisplayOptionsBody.tsx`, `phone/screens/PhoneList.tsx`, `app/surfaces/todayView.ts` and `useTodayView.ts`; `docs/phone-screens.md`.
- No op field, no new message (Cards, Show and Hide are already translated), no new dependency. The new code is in the lazy display panel and the list model; the entry chunk gains a few bytes.
