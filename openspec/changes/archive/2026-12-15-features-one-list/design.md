## Context

Since simple-core (#2746) Settings → Features starts with the workspace's eight tiles (`WorkspaceFeatures`, shared with Settings → Workspaces and the start guide), then the personal switches. Habits has a workspace switch (`features.habits`) and a personal synced preference (`user_prefs.habits`); Objectives sits under the workspace's `reviews` feature.

## Decisions

**D1. Group by purpose, not by scope.** A person looks for "the timer" or "goals", not for "switches stored on the workspace". Three groups: Planning, Work, Notes and habits. The scope stays in the behaviour (a workspace row writes the workspace), and shows only where it stops the user: a disabled switch with "Set by the workspace owner".

**D2. One row style.** Workspace features use `SettingRow` with a `Switch`, like the personal ones. The tiles stay where they are a picker (Workspaces → Features, Add more).

**D3. Habits is one row.** Checked = workspace allows it and the user's preference is on (`useHabitsEnabled`). On: if the workspace has it off, the owner or an admin online turns the workspace's switch on, then the user's preference; otherwise the row is disabled with "Set by the workspace owner". Off: only the user's preference, so other members keep Habits. The note "Habits has its own space in the sidebar" stays.

**D4. Objectives follows Reviews.** The `reviews` feature covers Objectives (workspaces spec), so the Objectives row shows only while Reviews is on, right under it.

**D5. Offline and demo.** A workspace row's switch is disabled offline and on the demo; one line at the top of the page says turning those on needs a connection, as before. Personal rows keep saving offline.

**D6. Row ids and search.** Workspace rows take the ids `feature-<id>` (no clash with `focus` or `calendar` anchors elsewhere in Settings); the personal rows keep theirs, so old links still land. Settings search indexes every row.

## Data model

None: the existing workspace `features` map and `user_prefs` fields.

## Interface budget

A settings page: no list chrome, no task properties, no sidebar destination, one scroll region. Rows go from 8 rows plus 8 tiles to 15 rows, each feature once.

## Size

No dependency. `WorkspaceFeatures` is no longer loaded on this page.
