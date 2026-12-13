# Proposal

## Why

Since "A calmer phone screen" (phone-calm D2), a phone's task page bar holds Back and the menu only; the next and previous task are the menu's first items. Stepping through a list, such as Today's tasks one by one, now takes two taps per task instead of one (GitHub issue #2630). On a computer the arrows are still in the header.

## What Changes

- **Arrows in the bar.** The task page's menu on a phone gains **Arrows in the bar**, a check item, off by default, offered while the task was opened from a list. On, the bar holds Previous task and Next task beside the menu, one tap each, disabled at the list's ends; the menu then leaves out its own Next task and Previous task and keeps the check item, which carries the place in the list ("4 of 10").
- **A choice of this device**, like the other phone-only presentation choices: no op field.

Unchanged: off, the bar and the menu are as before; `j` and `k`; the desktop page.

Out of scope: a synced preference; the place in the list in the bar; swiping between tasks.

Advances the ROADMAP item "UX polish (2026-11 feedback)".

## Capabilities

### Modified Capabilities

- `phone-ui`: "The task page's bar, Back and the menu": the arrows can be kept in the bar on the device.

## Impact

- `web/src/lib/taskBarArrows.ts` (new: the device key), `app/task-detail/TaskActionsMenu.tsx`, `phone/screens/PhoneTaskPage.tsx`, `PhoneTaskView.tsx`; `phoneScreens.test.tsx`; `docs/phone-screens.md`.
- One new message, "Arrows in the bar", in every catalog. No op field, no new dependency.
