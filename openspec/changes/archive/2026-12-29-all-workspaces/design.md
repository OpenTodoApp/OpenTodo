# Design: All workspaces

## Context

- A workspace partitions projects, labels, saved views and project-less tasks (`workspaces` spec, "What belongs to a workspace"). The device holds every workspace's data. `web/src/lib/liveTasks.ts` already keeps one snapshot with both `every` (every workspace's visible tasks) and `here` (the current workspace's). The switcher counts and the palette read `every`. Everything else reads `here`.
- A query with a `workspace:` term is evaluated over every workspace (`filter-queries`, "Workspace terms"). Cross-workspace *lists* are therefore already possible. Cross-workspace *day views* are not.
- Feature switches are per workspace and hide, never delete (`workspaces`, "Workspace features").
- `user_prefs.calendars_hidden` is keyed by workspace id (`calendar-feeds`, "Calendars shown per workspace").
- Issue #2411 asks for an automatic workspace holding all tasks *and notes*, with a setting to choose the workspaces it includes. #2300 asks for other workspaces' tasks in the Calendar of the current workspace, chosen with a filter. A commenter suggested a filter across workspaces. The reporter answered that a single list loses the layout.

## Options

### A. "All workspaces" as a switcher choice that combines the day views (recommended)

A pseudo-workspace on the device. Only Today, Upcoming and Calendar combine, and everything else switches to the item's real workspace when opened.

- Answers both issues' core: one day, all commitments, in the layouts people already use. #2300's "current workspace plus others" becomes "All, minus the ones I hid".
- Small surface. Three data sources switch from `here` to the filtered `every`. No server work beyond one additive preference.
- Respects the model. Nothing is ever *created* in a pseudo-workspace except through an explicit default (the default workspace's Inbox), so no write can land in a workspace the person did not see.
- Cost: a mode with fewer destinations. It has to be obvious that the sidebar is short on purpose. The control reads "All workspaces" and the three destinations are the whole sidebar.

### B. A per-view "Other workspaces" choice on Today, Upcoming and Calendar

A display-panel choice (per device), "Workspaces: This one / All", on each day view, staying in the current workspace.

- Closest to #2300's wording. No new mode and no switcher change.
- Cost: three switches to find and keep in sync, a sidebar whose counts disagree with the list (counts are per workspace), and quick add semantics that differ by view. Mixing "current workspace" chrome with other workspaces' tasks also blurs the partition the spec promises ("every view … acts on the current workspace only") inside one screen.

### C. A full aggregate workspace (the issue's literal ask)

All workspaces behaves like a real workspace: Inbox, projects grouped by workspace, labels merged by name, saved views, Notes, Habits, Review and Statistics, all combined.

- Most complete. Notes across workspaces as asked.
- Cost: every view, group, count and creation path needs a rule for "which workspace does this belong to". Labels and saved views with the same name in two workspaces need merging or disambiguation. Feature switches disagree between workspaces on every screen. Review, Statistics and Activity get new meanings. This is several changes, and most of it serves nobody who only wanted to see the day. A later change can grow A towards C one destination at a time (Notes next, if asked).

### D. Filters only

Add `workspace: any` (or `workspace: *`) as a shorthand and let saved views use the Calendar and Upcoming layouts.

- Reuses saved views entirely, and power users get it for free.
- Cost: the reporter already rejected "a single list". Calendar layouts for saved views are a large change of their own, and people who don't write filters never find it.

**Recommendation: A**, and D's shorthand separately if someone asks. The rest of this design assumes A.

## Decisions (for option A)

### D1 Combined mode is a device state, like the current workspace

The device's current workspace preference gains a reserved value `*` meaning All workspaces. It is never synced and never an op. A device that reads `*` while the account has one workspace (or the device's list says so) opens the default workspace, without a toast. The switcher offers All workspaces first, above the workspaces, only with two or more workspaces. Its counts are the sums of the counted workspaces' Today counts (Inbox is not shown for it).

### D2 Which tasks are shown

`counted = workspaces − all_workspaces_hidden`. Today, Upcoming and the Calendar read `every` filtered to tasks whose workspace (the existing partition: project's workspace, else parent's, else own `workspace_id`) is in `counted`. Today's existing filters (project, assignee, duration, nesting context) apply unchanged. The Calendar additionally drops tasks of workspaces with the `calendar` feature off (D5).

### D3 The preference

`user_prefs.all_workspaces_hidden`: string, a JSON array of workspace ids, default `""`. It is an additive op field declared once in `internal/sync/ops.go` `Schema`. Written as one op locally first, so it works offline and converges by last-writer-wins. Unknown ids are ignored on read and kept on write (the same rule as `calendars_hidden`), so a hide made on a device that knows a newer workspace survives. A malformed value reads as nothing hidden and is not rewritten until the person changes a switch. A new workspace starts counted. Rejected: a per-device choice. The issue asks for it in Settings, and a household setup is the same on every device.

### D4 Writes

No new write path. Editing a task in combined mode writes the same ops as in its own workspace, and `workspace_id` is never written implicitly. Dropping a task on a Calendar slot or an Upcoming day writes its date or slot as today. Quick add's default destination in combined mode is the default workspace's Inbox. The picker already groups projects by workspace, so the person can file elsewhere. Rejected: asking for a workspace on every quick add (one more step for the common case).

### D5 Feature switches

- The Calendar destination (and its `g` keys and palette commands) shows in combined mode when at least one counted workspace has `calendar` on. Its pages show only tasks of those workspaces.
- Each task row and the task panel apply the switches of the task's *own* workspace (a task of Family, where Time tracking is off, shows no Start timer, even next to a Work task that does). This is how a task opened from a link already behaves.
- Habits: a habit of a workspace with Habits off is left out of the combined views, as it is in that workspace's own views.

### D6 Calendar events

`calendars_hidden` gets the key `"*"` for combined mode, using the existing format and write rule (only the current key's entry is rewritten). A calendar is shown in All unless hidden under `"*"`. Hiding there doesn't touch any workspace's entry.

### D7 Navigation out of combined mode

Opening an address that names an entity (project, label, task page, saved view, notification) switches to that entity's workspace through the existing cross-workspace rule, with its toast. Opening the task panel (`?task=`) from a combined list does *not* switch: the panel opens over the combined view, like the palette's preview. The "Last used" start view records Today, Upcoming or a Calendar page with the combined mode. On launch with `*` and a last list that combined mode doesn't have, Today opens.

### D8 Interface budget

- Chrome above the first item: unchanged (no new row; the workspace control's label changes).
- Task properties: no new property. The workspace shows inside the existing project chip (its mark before the name; the workspace name in place of "Inbox" for a project-less task).
- Sidebar destinations in combined mode: 3 (Today, Upcoming, Calendar), within 6.
- Scroll regions: unchanged.
- Shortcuts: none added. The palette gets "Switch to All workspaces" beside the existing "Switch to workspace …" entries.

### D9 Data model impact

One additive field, `user_prefs.all_workspaces_hidden` (string). No migration, no server table, no route. Op schema regenerated. Image size and memory are unchanged: the every-workspace snapshot already exists and is already kept live for the switcher's counts.

## Risks

- **"Where is my Inbox?"** Combined mode hides most of the sidebar. Mitigation: the switcher's first row is "All workspaces" with the three destinations named in its accessible description, and a person leaves it with one choice.
- **Large accounts**: filtering `every` per render. The snapshot's derived lists are memoised per snapshot (`perList`), so the combined lists are one more derived list each.
- **Native widgets** keep showing the current workspace, and with `*` they show the default workspace until a follow-up.

## Decisions of the maintainer

- Q1. **Option A**: a combined day view, not a combined workspace.
- Q2. Combined mode does **not** include the Inbox. Quick add files into the default workspace's Inbox, and opening the Inbox switches to the default workspace.
- Q3. Notes follow in a **later, separate change** (a combined Notes list). Follow-up, not part of this change.
- Q4. On phones the bottom bar **keeps its existing tabs**. A tab that combined mode doesn't combine (the Inbox) switches to the item's workspace, as on desktop: for the Inbox, the default workspace. Its tab carries no count dot in combined mode, since the number it would show is not the one it opens.

## Follow-ups

- Combined Notes (Q3).
- Native widgets in combined mode.
- `workspace: any` filter shorthand (Option D), if asked.
