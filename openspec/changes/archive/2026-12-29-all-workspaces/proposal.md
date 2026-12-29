# All workspaces

## Why

People who keep separate workspaces for themselves and for shared life (issue #2411: one for me, one shared with my wife) still want one place that shows the day across all of them, without switching back and forth. Timeblockers ask for the same in the Calendar (#2300): the day is one day, whichever workspace a task lives in. Today a query with a `workspace:` term already reads every workspace, but it gives a flat list. The reporter needs Today's sections, Upcoming's days and the Calendar's grid, so it doesn't solve the problem.

The spec says today that "every view, group, count, search and quick add SHALL show and act on the current workspace only". Changing that is a product decision with several valid shapes. This proposal lays them out (design.md, "Options"), recommends one, and writes the specs for the recommended shape so it can be applied once the maintainer picks it.

## What Changes (recommended option A: a combined day view, not a combined workspace)

- **"All workspaces" in the switcher**, offered when the account has two or more workspaces. Choosing it puts the device in a combined mode, remembered per device like the current workspace and never synced.
- **Only the day views combine**: Today, Upcoming and the Calendar pages (Day, Week, Plan, Month, Year). The sidebar shows these three destinations with their counts and nothing else: no Inbox, no Projects, Labels or Filters groups, no Favourites. Opening anything else (a project, a label, a task's address, a notification, the palette's results) switches to that item's workspace, as links across workspaces already do.
- **Which workspaces count**: every workspace by default. Settings → Workspaces gets one switch per workspace on its General tab, "Show in All workspaces", stored in the synced preference `user_prefs.all_workspaces_hidden` (additive op field, a JSON list of workspace ids). Turning a workspace off hides its tasks from the combined views only.
- **Where a task comes from**: in combined mode a task's project chip carries its workspace's mark, and a task without a project shows its workspace's name where the project would be. Rows get no new property.
- **Changes are the usual changes**: completing, rescheduling, dragging in the Calendar or Upcoming, and editing in the task panel write the same operations as before. A task never changes workspace by being edited here. Quick add in combined mode files into the default workspace's Inbox unless a project is picked (the picker already lists every workspace's projects).
- **Feature switches still apply**: the Calendar destination shows when at least one counted workspace has Calendar on, and it shows only the tasks of those workspaces. Each task's own controls (time tracking, focus, locations, habits) follow its own workspace's switches. Calendar events follow `calendars_hidden` under its own key, `"*"`, so hiding a calendar in All doesn't hide it in any workspace.
- **Permissions don't change**: the device already holds every task the account may read in every workspace. No new server route and no new server-side reads.

Not **BREAKING**: one additive `user_prefs` field, no new environment variable, no change to the op log format. Older clients ignore the new preference and never show combined mode.

## Out of scope

- A combined Inbox, project list, labels, saved views, Notes, Habits, Review, Statistics, Activity or Trash. Notes stay per workspace for now; combined Notes are a later, separate change (design.md, Q3).
- Filters across workspaces: `workspace:` terms already exist. A `workspace: any` shorthand is Option D, not part of A.
- Choosing the combined set per device, or more than one combined set.
- REST, CLI and MCP: they already read across workspaces.
- Native widgets (Android and iOS): they keep showing the current workspace. Combined mode in widgets is a follow-up.

ROADMAP: not on the roadmap. GitHub issues #2411 and #2300.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `workspaces`: MODIFIED "The current workspace on a device" (the switcher's All workspaces choice and what it shows). ADDED "All workspaces", "Choosing the workspaces in All workspaces" and "Feature switches in All workspaces".

## Impact

- Web app: workspace control and switcher, sidebar, Today, Upcoming and Calendar data sources (they already have an every-workspace snapshot, `useTasksOfEveryWorkspace`), project chip, quick add default, Settings → Workspaces General tab, `calendars_hidden` read and write.
- Server: one additive `user_prefs` field in `internal/sync/ops.go` and the regenerated op schema. No route.
- Phone UI: the same switcher entry in the drawer. The bottom bar keeps its tabs; the Inbox tab switches to the default workspace (design.md, Q4).
- Docs: `docs/workspaces.md` gets a section.
