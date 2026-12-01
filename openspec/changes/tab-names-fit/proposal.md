# Proposal

## Why

At the Largest text size on a phone, the tab bar's names run into each other: "Upcoming" is wider than its tab, and because the name is only as wide as its text, `truncate` never applies and it spills over Today and Search. The text-size check missed it, as it only asked whether a name was cut.

## What Changes

- A tab's name is as wide as its tab, so a name too long for it ends in an ellipsis inside the tab. The tabs lose their 4 px side padding, so a name that fits today still shows whole.
- The text-size check asserts the four names are shown, none is cut, and each sits inside its tab.

Out of scope: shorter names, a smaller type step in the tab bar, or wrapping names to two lines. Advances the ROADMAP's accessibility work (text size, WCAG 1.4.4).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `appearance-preferences`: "Text size per device" says a tab name too long for its tab ends in an ellipsis inside it.

## Impact

- `web/src/app/TabBar.tsx`, `web/src/app/phoneFrame.tsx` (`TAB_FRAME`).
- `scripts/ui-check/text-size.spec.ts`.
- Baselines: `screens-shell--largest-text` at 375 px, light and dark.
- No server, data or sync change.
