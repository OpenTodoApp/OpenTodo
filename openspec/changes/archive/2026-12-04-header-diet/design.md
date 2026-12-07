# Design

## Context

`PageHeader` already draws one row (title, lead line, actions, menu, Help), and the phone bar already moves a project's Layout, Filter…, Select tasks and Add a note into the project menu (`usePhoneListActions`, `phoneGroups`). The desktop project header did not follow it, and several screens added rows outside the header. `budget.test.tsx` counted the list page's DOM children only, with an allowance of three for a project ("until task 4.4 moves the toggle into the header"), so a ten-item header was one row and the empty note's line fitted the allowance.

## Decisions

### D1. The project header: Share and the display options

The two actions are Share and the display options: Share is the one action a shared project needs at hand, and the display options now hold the layout, so every layout keeps one way to change how it looks. The filter joins the menu as on a phone (`ListFilter inMenu`: the menu opens from the overflow's **Filter…** item, headless and anchored at the menu button); its active chip stays in the header, since it is state, not an action. Select tasks (touch only) and Add a note are menu items too. The menu's items are the phone's (`projectItems`) without the layout group.

The lead line is part of the header's row, not chrome, so it keeps the project's progress (ring and "40%") and the members as a count ("2 members", the phone's words), then Read-only, In maintenance and the calendar layout's lead. The avatars, the role and the Public badge leave it: the members are behind Share, and a public project's Share button reads **Public** with a globe (the same ghost button) and opens the public links section, so the privacy state stays visible.

### D2. Display options with a lead

`DisplayPanel` takes a `lead` (rendered at the top of the popover) and a `trigger`, and `DisplayPopover` draws the button and popover around any content. A project's button names its layout ("Board ▾", `LayoutTrigger`, with "Display options" for screen readers), as Statistics' period button names its period, so the layouts' headers differ at a glance. In the Calendar layout the same button is a menu: the four layouts, then the calendar's own options, in place of the second sliders button; on a phone it is the bar's slot as in the other layouts, and the lead line is the bar's line, so a board, a timeline and the calendar layout get the same button with only the lead. `useListDisplay` returns `panel(lead)`. The project's lead (`ProjectDisplayLead`) is the layout radio group (`DisplayChoice`, moved out of the lazy body so it draws at once), the timeline's Days / Weeks while the timeline shows, and the list's Columns switch where custom fields are offered. The zoom is a device choice in a tiny store (`timelineZoom.ts`, the same `ot.timeline.zoom` key), read by the timeline and set from the panel. The compact-touch layout group in the project menu (`COMPACT_LAYOUT_QUERY`) and `LayoutSwitch` go: the panel works at every width.

### D3. The timeline's range on the grid's edge

Earlier, Today and Later are laid over the grid's top-start corner (where "Task" headed the names' column; the word stays for screen readers), outside the `role="grid"` element so the grid's keys never reach them, after it in the DOM so they draw above the sticky axis. On touch the axis is 44 px tall so the buttons fit it. The hint sentence goes with its row.

### D4. Index pages on a phone

`PhonePageHeader` leaves out a lead that is only a number or a fraction. Projects, Labels and Views pass one icon add as the bar's action (`barActions`) below `DESKTOP_HEADER_QUERY`, and their second create action as a menu item. Projects draws its tabs only while something is archived (or the archived tab is asked for by `#archived`). Its table collapses its header row below a 36 rem container (`visibility: collapse`, so the fixed layout keeps reading its column widths) and shows health under the name there. A saved view's Pin button goes: its menu already has Pin / Unpin.

### D5. Updates

One `Menu` with three groups (Project and Person as checked single choices, Kind as keep-open checks) replaces the selects in the header's second row. A feed row shows its project only when the row before it in the day has another project.

### D6. Reviews

`ReviewProgress` draws no phase names and no count badges (the step's spoken name keeps both); its button reaches 44 px on touch (`pointer-coarse:-inset-1.5`). `StepCard` draws no icon tile, no status badge and, from 640 px, no title row: the stepper names the step there, so the title (still the focus target) and the position are spoken only; below 640 px, where the stepper shows numbers, the title is one line at the body size. Back and Next are in the card's footer in both reviews, and Close the day offers its early close at every width. Finish review leaves the page header, with the "Last review" line: the last step's Next is Finish review, and the all-clear card holds it when every step is done.

### D7. Statistics

The period is always the menu button (`PeriodChooser`); the header's second row and `PERIOD_ROW_REM` go. The export is the page's overflow item. The cards drop the `ui-column` well. Six periods stay (see the proposal).

### D8. The budget checks

`chromeRows` starts the content at a task row, a timeline's grid or a board, and descends into the timeline's wrapper, so a row the layout draws above its grid counts. `PROJECT_CHROME_ALLOWANCE` is replaced by `MAX_HEADER_ACTIONS` (2) in `budget.json`; `headerActions` counts the shown buttons in the header's actions and lead, without menus and Help. The audit's M2 (`audit-measures.mjs`) does the same in the browser. A phone test covers Projects, Labels and Views. Why the old test missed the findings: it counted DOM children, so a crowded header was one child (finding 1); the project's allowance of three admitted the note row (2); the timeline's own rows sat inside its wrapper, which counted as content (3); the index pages have no `[data-list-page]` and were never measured (5).

## Interface budget

Every changed screen has fewer rows and fewer header actions: a project in every layout has the header and the quick add above its content, at most two header actions; the index pages, Updates and Statistics lose a row each; no new scroll region, sidebar destination or shortcut (`v` and `[ ] t` stay).

## Data model

None: no field, op, route or stored value changes. The timeline zoom keeps its device key.
