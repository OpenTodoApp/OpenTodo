# A people icon for Show tasks assigned to others

## Why

GitHub issue #2136: "Show tasks assigned to others" draws an open eye while the option is off and a check while it is on. The open eye suggests the tasks are visible when they are hidden, so the two states read as unrelated.

## What Changes

- While the option is off, the item draws its subject, a people icon (`users`), like every other checkable menu item draws its subject while off. While it is on, it keeps the check that every checked menu item draws.
- The label, the `menuitemcheckbox` role and `aria-checked` are unchanged. No new icon, field, op, route or dependency.

## Out of scope

- An eye with a slash while off and an open eye while on, as the issue asks. The item sits right after Show briefing and Hide briefing in the same menu, whose open eye and eye with a slash name the action; here they would name the state, so the same icon would mean opposite things in adjacent rows. And the menu kit draws a check for every checked item (pin, start view, Start with Today, repeating occurrences, calendars); one item that showed "on" another way would be the only exception.
- Any change to the menu kit (`web/src/ui/Menu.tsx`) or to the phone UI.

ROADMAP.md: none (a polish of an existing view option).

## Capabilities

### Modified Capabilities

- `task-assignment`: "Personal views hide tasks assigned to others" names the item's icon while off.
