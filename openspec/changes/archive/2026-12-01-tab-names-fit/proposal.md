# Proposal

## Why

At the Largest text size on a phone, the tab bar's names run into each other: "Upcoming" is wider than its tab, and because the name is only as wide as its text, `truncate` never applies and it spills over Today and Search. In 8 of the 12 other languages names overlap even at the default size ("Boîte de réception" by 17.6 px). The text-size check missed it, as it only asked whether a name was cut.

## What Changes

- A tab's name takes its tab's width (and 0.75 px of the 2 px gap on each side) and wraps at a space to at most two lines, balanced, never inside a word (Chinese and Japanese included); a word that does not fit ends in an ellipsis inside the tab. The bar does not get taller. The tabs lose their 4 px side padding, so a name that fits today still shows whole.
- The text-size check asserts the four names are shown, each sits inside its tab, and one that does not fit is clipped rather than spilling; at 100 % every English name is whole.

Out of scope: shorter names, a smaller type step in the tab bar, and the add button and the bar's inset at Largest. Advances the ROADMAP's accessibility work (text size, WCAG 1.4.4).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `appearance-preferences`: "Text size per device" says a tab name too long for its tab wraps at a space to two lines, and a word that does not fit ends in an ellipsis inside the tab.

## Impact

- `web/src/app/TabBar.tsx`, `web/src/app/phoneFrame.tsx` (`TAB_FRAME`).
- `scripts/ui-check/text-size.spec.ts`.
- Baselines: the stories that show the tab bar at 375 px, `screens-shell--largest-text` above all.
- No server, data or sync change.
