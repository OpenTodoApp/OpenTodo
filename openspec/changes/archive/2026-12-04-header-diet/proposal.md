# Proposal

## Why

Interface guide rule 2 allows one title, two visible actions, an overflow menu and Help; rule 4 keeps chrome above content, never between. An audit of seventeen screens found headers and rows that break both:

- The project header (list, board, timeline) held about ten things: a progress ring, member avatars, "2 · owner", a Public badge, a four-part List / Board / Timeline / Calendar switch, Share, filter, display, more and Help, and cut the title to fit them.
- An empty project note drew an "Add a note" row between the quick add and the first section.
- The timeline drew a Days / Weeks switch, Previous / Today / Next and a hint sentence on rows of their own between the quick add and the grid; the columns layout's lone "Columns" button took a row too.
- The calendar's header held "Show completed tasks" with its label beside the range switch and navigation.
- On a phone, Projects, Labels, Views, a dashboard and a saved view drew a bare count under the title, a row of create buttons, an empty "Archived 0" tab, a table header with a Health column that cut names, and a lone Unpin icon on its own row.
- Updates had three native selects on a second chrome row (three rows at 390 px) and repeated the project name on every row.
- The weekly review and Close the day showed phase eyebrows, "STEP 1 OF 7 · GET CLEAR", an icon tile, count badges on step circles smaller than 44 px, and "Finish review" as the first control.
- Statistics put its period choice on a second header row with its own menu, and its cards in a grey well.
- `budget.test.tsx` and the audit's chrome measure (M2) let all of this through.

## What Changes

- **Project header**: the title, Share (it reads **Public** in the warning tone while a public link is active) and the display options, then the project menu and Help. Progress is at the top of the menu; members are behind Share. The layout choice is the first part of the display options, in every layout; `v` still cycles layouts. Filter…, the quick filters, Select tasks (touch) and Add a note are menu items, as on a phone; an active filter stays a chip in the header.
- **Project note**: an empty note draws nothing; the project menu offers Add a note at every width; Shift+P still edits.
- **Timeline**: Days / Weeks is a display option; Earlier, Today and Later sit on the grid's top edge where the names' heading was; the hint sentence goes. The columns layout is a switch in the display options.
- **Calendar**: Show completed tasks is an item of the page's menu at every width.
- **Phone index pages**: no bare count under a large title; one add in the bar (other create actions in the menu); no Archived tab while nothing is archived; Projects' table header is for screen readers only and the Health column moves under the name, so names get the width; a saved view's Pin and Unpin live only in its menu.
- **Updates**: Project, Person and Kind are one Filter menu in the header (a sheet on a phone); a run of rows from one project shows its name once.
- **Weekly review and Close the day**: no phase eyebrows, no "Step n of m" eyebrow (both are spoken), no icon tile, no count badges on the step circles; step targets reach 44 px on touch; Finish review is the last step's action, and the all-clear card's when every step is done.
- **Statistics**: the period is one menu button in the header's row at every width; the cards sit on the page without a well.
- **Page headers**: the icon before the title goes from Weekly review, Close the day, Statistics and a dashboard without an icon of its own.
- **Budget checks**: `PROJECT_CHROME_ALLOWANCE` is gone; a project in every layout gets the two rows every list gets, a layout's own rows above its grid count, a header has at most two actions (`MAX_HEADER_ACTIONS`), and the phone index pages are checked.

Out of scope:
- Next, Loop, Daily check, Year, Waiting, Assigned and Someday (the `fewer-destinations` change moves or removes them).
- The task page and menus (#2474, #2475), helper lines and taglines (#2476).
- The number of Statistics periods: the guide said five, the statistics spec says six (today to last week). This change keeps six and corrects the guide; dropping one is a product decision.

Advances the ROADMAP item for the interface budget (calm, consistent screens). No data, op, API or environment change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: a page header's two actions; project header, calendar, Updates and phone index pages.
- `project-notes`: an empty note draws no row.
- `project-organization`: the project's progress in its menu.
- `public-links`: Public on the Share button.
- `project-timeline`: the range on the grid's edge, the zoom in the display options.
- `statistics`: the period as one button at every width.
- `weekly-review`: the stepper without eyebrows and badges; Finish review at the end.
