# Eye with a slash for hidden tasks of others

## Why

GitHub issue #2136: "Show tasks assigned to others" draws an open eye while the option is off and a check while it is on. The open eye suggests the tasks are visible when they are hidden, so the two states read as unrelated.

## What Changes

- While the option is off, the item draws the eye with a slash (`eye-off`), so its icon matches what the list shows. While it is on, it keeps the check that every checkable menu item draws.
- The label, the `menuitemcheckbox` role and `aria-checked` are unchanged. No new icon, field, op, route or dependency.

## Out of scope

- An open eye while the option is on, as the issue asks: the menu kit draws a check for every checked item (pin, start view, Start with Today, repeating occurrences, calendars), and one item that showed its state another way would be the only exception. The check stays the one sign of "on" across the app.
- Any change to the menu kit (`web/src/ui/Menu.tsx`) or to the phone UI.

ROADMAP.md: none (a polish of an existing view option).

## Capabilities

### Modified Capabilities

- `task-assignment`: "Personal views hide tasks assigned to others" names the item's icon while off.
