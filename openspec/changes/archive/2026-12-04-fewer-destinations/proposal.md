# Proposal

## Why

OpenTodo had grown more places than ideas. Next and Anytime both listed undated work to do; Waiting, Assigned to me and Someday were destinations that most people open from the weekly review; the Loop home repeated the Inbox count and the review's due dot; the Daily check was a second Today; the Calendar's Year drew no task; and "board" meant both a project's kanban layout and a page of saved views. Each place is one more thing to learn, one more row in the sidebar and one more name for the same idea. The owner approved a simplification: fewer places, one name per idea.

## What Changes

- **Next folds into Anytime.** Anytime gains "First task per project" in its menu, which lists each project's next action by context, as Next did. `/next` opens `/anytime/first`. The "Without a next action" group becomes one quiet link ("2 projects without a next action") that lists those projects with their next-step fields. "Next action" is the one name for the idea.
- **Waiting, Assigned to me and Someday become built-in views** on the Views page, pinnable to the sidebar's Favourites like any view. Their addresses, keys and lists are unchanged.
- **"Board" is a project's layout only.** The page of saved views is a **dashboard** everywhere: "New dashboard", "Empty dashboard", "Dashboards". The New view page has one name, with no "Filter" heading over its panel.
- **The Loop home is removed.** `/loop` opens Today. "Process the Inbox" is the one name for clarifying; the start guide and Settings no longer offer the Loop home as a start view.
- **The Daily check is removed.** Its focus pin moves into Today: `f` puts the selected task in today's focus (Three tasks or Bento, by the same rules), and Today lists the focus first. The line written in Close the day is shown in Today's header. `/review/daily` opens Today.
- **The Calendar's Year range is removed**: the switch is Day, Week, Month, Quarter, Plan. `/year` opens Month on the same date; a device whose last range was Year opens Month.
- **Six primary destinations in every mode**: Inbox, Today, Upcoming, Anytime, Calendar and Views, within the interface budget. Projects is opened from the Projects group's "All" action and `g Shift+P`, as before.

No op schema change, no new mandatory environment variable, no dependency. **Not BREAKING**: every removed address redirects, and stored preferences, pins, start views and remembered lists that name a removed place fall back to its replacement without being rewritten.

## Out of scope

- The method's vocabulary of moves (Catch, Clarify, Place, Do, Review) on its Help pages and the method hints beside page titles. They name the method's ideas, not places; renaming them is a separate change.
- Merging the "Lists with method hints" and "Full Open Loops method" choices, which now differ only by the Monthly look's marker and Today defaults.
- Passing mentions of the removed places in other capabilities' specs (first-run, task-list-presentation, undo-history, web-app, mcp-server, routines, date-time-preferences, workspaces, design-system, time-blocking, month-view, planner-view, today-closed-list, focus-mode, project-organization, site-bundle, statistics, settings-navigation): listed in design.md for a follow-up wording change. Behaviour there is unchanged.
- The server's MCP tool `set_today_focus` and the digest: they already use today's focus and the next-action rules, not the removed screens.

ROADMAP.md: none (a simplification approved by the owner).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: six primary destinations in every mode; the drawer; the addresses of folded places.
- `appearance-preferences`: promotable destinations and the destination order without the removed places.
- `builtin-view-options`: First task per project on Anytime.
- `custom-views`: dashboards and one name for New view; built-in views on the Views page.
- `method-views`: Next is removed; Waiting is a built-in view; mentions of the Loop home go.
- `open-loops`: the Loop home and the Loop pulse are removed; How you work no longer arranges the sidebar or offers a start view.
- `weekly-review`: the Daily check is removed; today's focus moves into Today.
- `task-assignment`: Assigned to me is a built-in view.
- `quarter-view`, `calendar-feeds`, `year-view`: the Year range is removed.

## Impact

- Web app: router, sidebar destinations, appearance preferences, favourites (`list:` entries), Views page, Anytime's menu and next actions, Today's focus group and `f`, Close the day's preview, the shortcut registry and palette, locales (13 strings added, 105 removed in every catalog).
- Removed: the Loop home and its moves, the Daily check screen and toast, the Year view, their stories and baselines.
- Docs: the method guides, the views and calendar guides, keyboard shortcuts (generated), Help.
- Scripts: the e2e smoke, the docs screenshots and the layout screens list.
- Native shells and the extension deep-link only `/today`, `/upcoming`, `/inbox`, `/day/…` and `/month/…`, which are unchanged.
