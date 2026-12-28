# Design

## D1. One widget, the Project widget's kind

The List widget is the Project widget with more choices, under the same kind (`ProjectWidget`), so a widget already on a Home Screen keeps its project or view. The choices are `list:today`, `list:upcoming` and `list:inbox`, then the published projects and saved views (`view:` prefix) as before; ids of projects never start with `list:`. With no choice the widget shows Today, so a new widget is useful before it is edited. While the account is locked the app's own lists are still offered (they show the count only); projects and views are not.

## D2. Upcoming from the existing publication

The web app already publishes `upcoming` for Android's Upcoming widget (rows with `date`, `due`, `time`, `priority`, `deadline`, `subtasks`, `projected`). The iOS shell now reads it leniently, as `inbox`; projected occurrences are left out (they cannot be ticked). Rows go under a heading per day; a heading takes one of the widget's lines. A tick names the occurrence (`<id>@<due>`), as on Android.

## D3. Sizes

Small: titles only, five lines; medium five lines; large thirteen; the last line is "+N more" when rows are left over. The Lock Screen rectangle shows the list's name and count and the first two titles, hidden on a locked phone that hides Lock Screen widget data (`privacySensitive`).

## D4. The +

Medium and large only: a small widget opens a single address. The + opens `opentodo://add?list=<today|upcoming|inbox|project:<id>>` (none for a saved view), which the app opens at `/?add=&list=…`. The web app reads `list` only with `add`, checks it, and opens quick add with that list's route as the defaults' route (`taskDefaults`: today, tomorrow, the project, nothing for the Inbox), where an opening from outside the app otherwise takes the Inbox's (#2636). Typed attributes still win.
