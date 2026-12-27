## Why

Some people date only what has a date and pick the rest of their day with a label or a filter (GitHub issue #3273). Today lists only dated tasks and the focus, so their picks live in a separate view.

## What Changes

- Today’s **Display options** gain **Also show**: **Nothing** or one saved list view.
- Today lists that view’s open tasks in their own group, named after the view, right under **Today’s focus**; a task in both shows once, in the view’s group, and a focus task stays in the focus. The dated groups stay as they are.
- The choice is synced for the account (`user_prefs.today_view`, additive). A deleted view or a dashboard reads as none.

## Impact

- Op schema: `user_prefs.today_view` (string, default ""). Web: `lib/todayViewPref.ts`, `listGroups.ts`, Today’s display panel.
