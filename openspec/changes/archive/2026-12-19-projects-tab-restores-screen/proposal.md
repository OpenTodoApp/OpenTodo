# The Projects tab returns to the project last shown

A report from a person using the phone UI (issue #3244).

## Why

Opening a sub-project from Projects, switching to Today and tapping Projects again lands on the top-level Projects screen, losing the project that was open. The tab is current inside a project, so returning to it should restore that screen.

## What Changes

- The Projects tab (phone bar, tablet rail and the native frames that share their actions) returns to the project last shown this visit when another screen is current.
- From a project itself, tapping Projects still opens the top-level Projects page, so every project stays one tap away. Showing that page makes it the screen the tab returns to.

Not **BREAKING**. No op field, no server change, no new environment variable, nothing stored or synced: the remembered screen lasts for the visit only.

## Out of scope

- Remembering the screen across a reload or on another device.
- The sidebar's **All** next to Projects and the `g` then `Shift`+`P` shortcut, which keep opening the top-level page.
- Restoring scroll position or a task page opened from the project.

ROADMAP.md: polish of "Calm mobile" (phone UI).

## Capabilities

### Modified Capabilities

- `app-shell`: the Projects tab's destination ("Phone navigation").
