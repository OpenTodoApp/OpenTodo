# Design

## D1. Next is Anytime's "First task per project"

Anytime and Next both answered "what can I do now, with no date?": Anytime by project, Next by the first actionable task of each project, by context. The option keeps Next's list exactly (`NextActions`, the same `nextGroups` and `MethodRules`), titled Anytime, with the option checked in its menu. Anytime in full keeps its own menu item to turn it on.

The choice is the address, `/anytime/first`, and is remembered per device (`opentodo.anytime.show` in local storage), like the Notes page's Graph mode. A synced preference would need a new `user_prefs` field, which this change does not add (no op schema change). The sidebar's Anytime opens the choice last made on this device. `/next` opens `/anytime/first`.

Both modes share Anytime's header (no icon) and quick add, so the option reads as a way of showing Anytime, not another page. The "Without a next action" group of Next stays out of sight until asked for: the only lead line is "N projects without a next action", a link that lists those projects after the next actions, each with its "Add next step" field and menu (`placeRows.tsx`), and focuses the first field. The weekly review's project walk only shows the projects due for review, so it is not the same door. *Rejected*: the group always shown (it was the Loop home's Place move again, and pushes the list down); a link to the project walk (it skips projects not due); a "N next actions" count (the group bars carry it).

## D2. Waiting, Someday and Assigned to me are built-in views

The Views page lists them first under "Built-in views", each with Pin. A pin is a favourites entry of a new kind, `list:<id>`, in the existing `user_prefs.favourites` string: no new field, and clients that predate it keep the entry as an unknown kind, as for notes. A built-in view cannot be renamed or deleted, so its menu in the Favourites group is Pin, Move up and Move down.

A user who promoted Someday, Waiting or Assigned to me to the sidebar before keeps it in reach: `favouritesOf` lists a promoted built-in view as a favourite after the named entries, the way a pinned saved view the list does not name is listed, and unpinning it removes the entry from `sidebar_destinations` in the same op. Nothing is written on read. *Rejected*: keeping them promotable (the six fixed destinations already fill the budget, so a promotion would always overflow it); migrating the promotions by writing on launch (a write nobody asked for, on every device).

## D3. One name each: dashboard and New view

"Board" now only names a project's board layout. Every UI string that meant a page of saved views says "dashboard": the Views page's section and action, the chooser, the dashboard keys' descriptions and the cheat sheet's section. Data and API keep `kind: dashboard`. The filter panel on New view and on a saved view loses its "Filter" heading; the match count stays as its first line, so the page is named once, in its header.

## D4. The Loop home goes

Its strip repeated the Inbox count and the review's dot; its moves were Process the Inbox, the project walk and today's focus. All of these stay where they live. `/loop` and `/loop/<move>` open Today; the Settings and start guide offer to make it the start view goes; a stored start view `loop` resolves to Today, a `next` one to Anytime, and a Last used `loop`, `next` or `year` to Today, Anytime or Month, without rewriting the stored value. The Loop pulse goes with it; Statistics keeps its figures.

## D5. Today's focus moves into Today

Today lists the focus first under "Today’s focus" (the Bento order in Bento style), and a focused task is not repeated below. `f` in Today runs the same rules as the task menus' Add to today’s focus / Put in a slot (`runFocusPress`), which the row's revealed actions on Today and the command palette also offer, so the focus is found without the key, so Bento's slot picker opens for an unestimated task. Presses are chained so quick `j f j f` each read the focus the press before wrote (the Daily check had the same guard). Yesterday's line from Close the day is shown in Today's header after the briefing. The Daily check screen, its once-a-day toast, `g Shift+R` and the `daily_at` writes go; `review.daily_at` stays in the schema, unread.

## D6. The Year range goes

The Year drew density marks and no task; Quarter keeps the same marks and keyboard grid, and Month stacks up to six months. The range switch is five long; `g y` and the `year.*` keys leave the registry; `/year[/date]` opens `/month[/date]`; a device whose remembered range is `year` reads it as Month. The density helpers in `lib/yearView.ts` stay for Quarter.

## D7. The six primary destinations

Inbox, Today, Upcoming, Anytime, Calendar and Views, in every "How you work" mode, so the method no longer arranges the sidebar and the Appearance switches are never disabled. Calendar stays primary: it is a daily destination and a workspace feature with its own off state, and hiding it under More would hide the day's schedule view. Projects is the seventh candidate in the brief: it is not a row of its own, because the Projects group header already carries "All" and `g Shift+P` opens it, so the budget of six holds.

The More group keeps Completed, Review, Statistics, Focus, Habits, Updates, Locations, Routines, Trash, New view and Ask. The phone drawer lists Anytime, Calendar and Views (the tab bar holds the other three).

## Interface budget

- Primary destinations: six by default, `MAX_PRIMARY_DESTINATIONS` (tested in `sidebar.test.tsx`).
- Chrome above the list: unchanged on Anytime (header and quick add) and on Today, where the focus is a list group, not chrome, and yesterday's line joins the briefing inside the header.
- Shortcuts: `today.focus` (`f`, view scope on Today) is new and conflict-free (the registry's conflict test); `go.next`, `go.loop`, `go.daily`, `go.year`, `review.focus` and the `year.*` keys are removed.
- No new scroll region; the Views page adds one short group.

## Data model impact

None. No field is added, renamed or removed; `favourites` gains entries of a new kind in its existing string, and `daily_at` is no longer written. Offline and convergence are unchanged: pins and promotions are the same last-writer-wins `user_prefs` fields, today's focus the same `review` fields.

## Size impact

No dependency. The Year view, the Loop home and the Daily check leave the bundle; the first load shrinks slightly (Today's focus group uses code already on it).

## Follow-ups

Passing mentions of the removed places stay in these specs' requirements and are corrected in a wording change: first-run, task-list-presentation, undo-history, web-app, mcp-server, routines, date-time-preferences, workspaces, design-system, time-blocking, month-view, planner-view, today-closed-list, focus-mode, project-organization, site-bundle, statistics, settings-navigation, keyboard-shortcuts, open-loops ("References to the method", "Context labels", "One method vocabulary") and weekly-review ("Finishing a review", "Monthly look", "Close the day is reachable", "Closing the day"). The open change `choose-next-action` names Loop home → Place in its ADDED requirement; its project-walk half still holds.
