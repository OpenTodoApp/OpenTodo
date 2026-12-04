# Proposal

## Why

A design review of the `make shots` screens found text that teaches or explains instead of letting the layout speak, against the bar in `AGENTS.md` (cut taglines, helper text and secondary labels) and rule 5 of `docs/interface-guide.md` (keyboard hints are discoverable, not printed):

- **Printed keyboard instructions:** a sentence under Month, Plan, Quarter and Year ("Arrows move the focused day… j / k select, q adds…", cut off at the bottom of a short window), one between the timeline's toolbar and its grid ("Drag a bar to move its dates… Shift+← → its deadline"), one at the top of the Daily check ("Select a task and press f… c completes, Enter opens", also on a phone), the foot of the label and assignee pickers ("Enter toggles or creates · Esc closes"), the command palette's prefix sentence ("Type + to add, > for commands, ? to ask") and a `P` keycap inside the Inbox's Process button.
- **Taglines and helper lines:** Trash's "Deleted permanently after 30 days" (each row already says how many days are left), Updates' "What changed in your shared projects" and the labels before its self-naming filters, the footnote under All projects, the Share dialog's explanations, three helper lines on Statistics, the empty comments tab's explanation, and on the assistant a second greeting line, a faded logo behind it, an explanation paragraph and a "Start from a skill" label with a lone × beside it.
- **The filter page's syntax sheet:** about fifteen dashed rows under an empty query and "No conditions yet: every open task matches." The sheet also uses "overdue", which the product calls "Earlier". Help has the syntax.

The review also saw key badges on the phone's bulk-actions sheet. The shared mechanism already hides them on a touch-only device (keyboard-shortcuts "Keyboard hints only where a key can be pressed"). The screenshot ticked the rows with `j`, `x` and Shift+↓, and a hardware key press is how the app learns that a keyboard is attached. The shot now ticks by touch, and the sheet shows no badge.

## What Changes

- Remove the printed keyboard instructions listed above. The keys still work, and they stay in tooltips, menus, the palette's command rows, the cheat sheet, the keyboard guide and the spotlight.
- Remove the taglines, helper lines, explanation paragraphs and the assistant's watermark and second greeting line. The assistant keeps its small mark (the sheet's), the greeting and the line under the composer that names the provider and model (where a turn is sent); hiding the starters moves into the Skills menu. The Share dialog keeps one consequence line per link section. Statistics' completion bars name their unit ("1 task").
- The filter page lists every open task while the query is empty.
- Remove the filter syntax sheet and the root group's empty sentence. A nested empty group keeps its line.
- `make shots` and the layout check tick rows by touch on a touch-only device (`tickTwo` in `scripts/ux-audit/layout-screens.mjs`).

Out of scope:
- The Share dialog's structure (another change may restructure it). Only its three explanation paragraphs go.
- Other keys-only lines that the review did not name: the saved view's query line, the date field's grid line, the Members and Users panels' keyboard line, Share capture's line and the Vim bar. They are left for a follow-up.
- Any change to shortcuts, the registry, the touch-keyboard rule or the "Show shortcut hints" preference.

Advances ROADMAP.md: the Design refresh (keeping the design system enforced as the app grows).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keyboard-shortcuts`: keys are not printed as instructions; the touch-hints requirement loses its example of a picker's hint line.
- `command-palette`: the footer names the keys that choose and run, and the cheat sheet lists the prefixes.
- `project-timeline`: no hint between the toolbar and the grid.
- `filter-queries`: no usage hint under an empty query.
- `in-app-assistant`: the Ask page's empty state is the small mark, the greeting, the composer and the starters.
- `design-system`: no taglines or helper lines (Trash, Updates, All projects, Statistics, Share).

## Impact

- Web app only: `MonthView`, `PlanView`, `calendar/MonthsSpanView`, `TimelineView`, `review/DailyCheck`, `LabelPicker`, `task-list/ListChrome`, `views/QueryResults`, `palette/BarParts`, `FilterView`, `filter/FilterBuilder`, `TrashView`, `FeedView`, `ProjectsView`, `review/StatsView`, `ShareDialog`, `InviteLinksSection`, `PublicLinksSection`, `assistant/AssistantWelcome`, `AssistantPage`, `AssistantPanel`. 36 messages leave every catalog.
- `scripts/ux-audit/layout-screens.mjs` (`tickTwo`).
- Docs: `docs/search.md`, `docs/filters.md`.
- No server, op, sync or data change, no dependency, no environment variable.
