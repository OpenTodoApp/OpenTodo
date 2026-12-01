## Context

`MenuItem` (`web/src/ui/Menu.tsx`) draws a check in its icon slot while `checked` is true and the item's `icon` otherwise. Every checkable item with an icon follows one pattern: the icon names the item's subject while off (Start with Today `sun`, Calendars `calendar-range`, Show repeating occurrences `repeat`, Make this the start view `house`) and the check replaces it while on. "Show tasks assigned to others" passed `eye`, so it drew an open eye while the tasks were hidden.

## Decisions

### D1: The subject icon `users` while off, the check while on

The item passes `icon="users"`: while off it draws people, the subject of the option, and while on the kit's check, like every other checkable item. The state is carried by the check and by `aria-checked`, never by the icon.

The issue asks for an eye with a slash while off and an open eye while on. `ListMenu.tsx` renders the briefing item right before this one (`{toggle}{othersItem}`), and there the eye names the action: Show briefing draws an open eye, Hide briefing an eye with a slash. On this item the same icons would name the state, so an eye with a slash would mean "hide" in one row and "hidden" in the next. An open eye for on would also need the menu kit to let one item drop its check, making it the only checked item without one.

Alternative: `eye-off` while off and the check while on. It reads the off state correctly on its own, but clashes with the briefing item next to it.

## Interface budget

No new row, property, sidebar destination, scroll region or shortcut: one icon name changes in an existing menu item.

## Data model, size and memory

None. `users` is already in the bundled icon set (`web/src/ui/icons/lucide.ts`).
