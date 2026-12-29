# Proposal

## Why

The task panel and the task page end in a row of four tabs: Comments, Activity, History and Time. Looked at on the seeded preview on 2026-12-07 (`shots/ideas/inbox-task-detail-1280-light.png`), a task with no comments shows the tab bar, "No comments yet." and an empty panel down to the composer. The story of a task, what was said and what changed, is split over two tabs that overlap:
- Activity already lists comment events, which then open the Comments tab.
- History repeats Activity's field changes, with restore added.
- Time is a list most tasks never fill.

Separately, the How line reads "Priority · errand": the empty priority and a label share one line, so a label looks like a kind of priority.

## What Changes

- **One timeline instead of four tabs.** Under the task's content the panel, the page and the phone show one list, oldest first, ending at the composer:
  - the task's creation;
  - comment threads in full, with reply, edit and delete as today;
  - changes as the grouped runs Activity draws today.
  A comment appears once, as its thread. A filter under the heading "Activity" offers All and Comments, remembered on the device, and stays pinned as the tab bar did. Older changes load from the server at the top when online. The timeline reads local data, offline too.
- **Version history moves to the task's menu.** It opens in a dialog (a sheet on a phone) with the same versions and restore actions, and still needs a connection.
- **Time becomes a part of the How line**: "P2 · 2 h · 35m tracked", ticking while an entry runs, shown while time tracking is on and the task has time. Activating it, or Time entries in the task's menu, opens the entries in a dialog with the total, Start or Stop and manual entries. Statistics' time entries open the task with that dialog open.
- **Labels get their own facet line**, under How, shown when the task has a label. How keeps priority, estimate and tracked time.

Nothing new is written and no data moves. Comments, activity and time entries are already on the device, and history is already read from the server, so offline use and convergence are as before.

Out of scope:
- **Reordering the panel** (notes before the properties): considered and dropped. The panel's properties-first order is deliberate (`task-panel-notes-below`, GitHub issue 444, "so long notes never push the facts out of view") and is pinned by web-app "Properties first in the panel".
- The project's activity panel.
- The comment composer's behaviour.
- What History or Time store or compute.
- The Focus button in the header.
- `click-selects-title`'s requirement "Task details in a side panel": its scenarios mention the Comments tab. It is aligned after that change archives (tasks 6.1).

Advances the ROADMAP section "UX polish (2026-11 feedback)" ("each one gives a screen a single job").

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-app`:
  - "Task panel layout", "Task panel facets", "Task panel comment composer" and "Task panel in viewer mode" change.
  - "Task timeline", "Timeline filter" and "Version history and Time entries from the task" are added.
  - "Task panel tabs" and "Conversation tabs stay reachable" are removed.
- `comments`: "Comment thread in the client" shows threads in the timeline.
- `activity-log`: "Per-task activity" and "Grouped activity runs" are in the timeline, oldest first.
- `trash-and-history`: "Revision history" and "Readable versions" are in Version history.
- `time-tracking`: "Time tab and manual entries" and "Tracked time of a repeating task" are in Time entries and the How line.
- `statistics`: "Time entries list" opens the task with Time entries open.
- `focus-mode`, `mcp-server`, `end-to-end-encryption`: one scenario each names Time entries instead of the Time tab.
- `design-system`: "Tab rows scroll only sideways" no longer uses the task tabs as its example.

## Impact

- Changed:
  - `web/src/app/task-detail/ConversationTabs.tsx` becomes `TaskTimeline.tsx`, merging `CommentsTab` and `ActivityTab`.
  - `HistoryTab.tsx` and `TimeTab.tsx` are rendered in dialogs.
  - `TaskDetail.tsx`, `TaskPageView.tsx`, `web/src/phone/screens/PhoneTaskPage.tsx`.
  - `TaskActionsMenu` gains two items.
  - `web/src/lib/facets.ts` and `Facets.tsx` get the Labels line and the tracked part.
  - `taskTab.ts` gets a one-time read of `ot.taskTab`.
  - `openTaskOnTab` becomes `openTaskTime` for Statistics.
  - `scripts/ux-audit/screens.json`: the overlays `panel-comments`, `panel-activity`, `panel-history` and `panel-time` change.
- Tests: about twenty files in `web/src/app/task-detail/` (listed in tasks.md), `budget.test.tsx`, `sidePanel.test.tsx`, the Statistics tests; stories `panel.stories.tsx`, `comments.stories.tsx`, `activity.stories.tsx`, `history.stories.tsx`.
- Docs: `docs/interface-guide.md` (the task page), `docs/comments-and-activity.md`, `docs/task-history.md`, `docs/time-tracking.md`, `docs/task-panel.md`, `docs/keyboard.md`, `docs/public-links.md`.
- No op field, no route, no server change, no environment variable, no dependency.
