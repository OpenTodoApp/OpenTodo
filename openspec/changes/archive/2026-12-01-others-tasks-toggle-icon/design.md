## Context

`MenuItem` (`web/src/ui/Menu.tsx`) draws a check in its icon slot while `checked` is true and the item's `icon` otherwise. Every checkable item with an icon follows this: the icon names the subject while off and the check replaces it while on. "Show tasks assigned to others" passed `eye`, so it drew an open eye while the tasks were hidden.

## Decisions

### D1: `eye-off` while off, the check while on

The item passes `icon="eye-off"`. While off it draws the eye with a slash, which says the tasks are hidden; while on it draws the check, like every other checked item. An eye for on, as the issue asks, would need the menu kit to let one item replace its check, making it the only checked item without one. Keeping the check keeps one sign of "on" across every menu; dropping the open eye removes the misleading part.

Alternative: a subject icon such as `users`. It is neutral but says nothing about the state, and the issue's complaint is about reading the off state.

## Interface budget

No new row, property, sidebar destination, scroll region or shortcut: one icon name changes in an existing menu item.

## Data model, size and memory

None. `eye-off` is already in the bundled icon set (`web/src/ui/icons/lucide.ts`), used by Hide briefing.
