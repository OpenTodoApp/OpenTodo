## Why

Since #2746 a new account starts with the core, and the start guide's **Add more** step lists the other features. But the tiles carry only a name: "Reviews", "Focus", "Locations" or "Routines" tell a newcomer nothing, and the community survey behind #2750 found that "Didn't know it existed" was the most common answer for Routines (45), Next (37) and Habits (36). After the guide, finding a feature depends on looking for it in Settings or the More menu. The guide also asks for the most abstract choice, how much of the Open Loops method to use, before the person has seen what the app can do, and its Add more sentence says the app starts with "tasks and lists" while Calendar is already on.

## What Changes

- **Add more** shows each feature tile with one plain line saying what it is for, in the order people ask for them most (Notes, Habits, Routines, Calendar, Focus, Reviews, Time tracking, Locations), says the app starts with tasks, lists and the calendar, and links to a new Help page, **What else it can do**, with one example per feature. Settings → Features shows the same lines on its workspace tiles.
- The guide's steps become: add your first task, **Add more**, then **How do you want to work** (with light or dark), so the method choice comes after the person has seen what exists.
- Two one-time suggestions, each a second control on a toast the action already shows, never a dialog or a banner:
  - completing a repeating task for the third time offers **Track as a habit** (while Habits is not switched off);
  - adding a task whose title matches two tasks completed in the last five weeks offers **Repeat every day** or **Repeat every week**, from the gap between them.
  Each suggestion is offered at most once per account, recorded in the additive preference `tips`.
- A quiet button in the sidebar's footer, beside the bell, with the blocks icon and the number of features off ("7 more features"), while the workspace has features off and the person can turn them on. It opens a sheet with the same described tiles, so nobody has to look in Settings to learn that more exists; "Hide this button" removes it on every device.
- A Help page, **What else it can do**, with one example each for Notes, Habits, Routines, the Calendar, Focus, Reviews, Time tracking, Locations and Next.

Out of scope: tours or coach marks, suggestions for Routines (they are automation rules, which a repeated title does not reveal), any change to what a new account starts with, and the native apps' own onboarding. Advances #2750 and the ROADMAP "Simple core" item's discovery half.

No new mandatory environment variable; the op log only gains one additive user_prefs field.

## Capabilities

### Modified Capabilities

- `first-run`: "Three-step first run" (step order, Add more's lines, order and link).
- `settings-navigation`: "Features page" (the workspace tiles carry the same line).

### New requirements in existing capabilities

- `first-run`: "One-time suggestions", "More features in the sidebar" and "What else it can do".

## Impact

- Op schema: `user_prefs.tips` (string, additive).
- Web: `app/FirstRun.tsx`, `app/WorkspaceFeatures.tsx`, `app/FeaturesSettings.tsx`, `lib/features.ts`, `app/undoable.ts`, `app/task-list/useListScreen.tsx`, `app/SidebarFooter.tsx`, new `lib/tips.ts` and `app/MoreFeaturesEntry.tsx`, the `blocks` icon; new strings in every locale.
- Docs: `docs/what-else.md`, `docs/workspace-features.md`, `docs/your-first-task.md`.
