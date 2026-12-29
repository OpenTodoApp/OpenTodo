# Design

## D1. One read for every row

The rows read the user's people and links once, through a context the app provides (`RowPersonsProvider`), not a live query per row (large-list-performance). `Persons.with(task)` gives the people the task is linked to, the link made last first, leaving out whom it waits on (the row and the Who line already name them), anyone archived or who has died, and names this device cannot read. A person's page wraps its rows so they leave that person out (`ExceptThem`), as `WaitingOnThem` shortens their waiting rows.

## D2. Where it stands

pixari chose B (OT-1542): the face and name under the title, beside the date. On the web row it is the first of the facts the column does not hold, so from 40 rem it is on the line under the title and below 40 rem in the one muted run; the phone row (precision-phone D2) keeps its single cell and leaves it to the task page, as it does labels and the project. The assignee's Show on rows switch covers it: both say who the task is about. The open task has a With line after the facets, each person a link to their page and a + that opens the people picker from the task's menu (people D3) in the panel's popover; a task linked to nobody has no empty line, the menu's Person item links someone.

## D3. Native surfaces

No task semantics in Swift or Kotlin: a native row gets the people as one more fact (`people`, "Marta +1") after the assignee for a shell that lists `row-details`, and the task sheet a `people` row ("With", the names). Both lists are open in the bridge, so the apps draw them with no change; there are no faces natively yet.

## Interface budget

No chrome above a list, no sidebar destination, no shortcut, no setting. One fact on rows that have a link, one line in the open task that has one.
