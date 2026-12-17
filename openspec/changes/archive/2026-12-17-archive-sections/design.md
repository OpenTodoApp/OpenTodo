# Design

## D1. A synced field and a menu item

`section.archived_at` (`kNullableNumber`, default null) holds when the section was archived; Unarchive writes null. It is one change with Undo ("Section archived", "Section unarchived"); the section's tasks are not written. "Archive section" sits before "Delete section" in the section menu (menus-one-order), "Unarchive" in its place on an archived section. An Inbox section has no project list to leave, so it does not offer either. Rejected: moving the tasks to a hidden state (the maintainer chose to leave the tasks unchanged), and a per-device hide (it must follow the person and the project's members like the section itself).

## D2. The Archived sections group

The list's section buckets keep the archived sections; the list leaves them, and the top-level tasks in them, out of every grouping (sections, none, a property) and of the Later group, and ends with one group "Archived sections" whose count is the number of archived sections. It is folded by default; opening it is kept per device (`project:<id>:archived-sections:open` in the collapse set, like a section's Later). Open, each archived section follows with its own heading, menu, fold and its tasks, Later ones included. Rejected: a separate page (one more destination for a rare need).

## D3. The board

Board columns leave archived sections out, and so do the status and assignee boards. Their tasks are reachable from the list's group.

## D4. Everything else is unchanged

Today, Upcoming, search, the sidebar counts, reminders and feeds read tasks, not sections, and are unchanged. The REST API reads and writes `archived_at` like the section's other fields. Section pickers, assistant tools, the public list page and the display screen still show an archived section like any other: a later change can hide it there.
