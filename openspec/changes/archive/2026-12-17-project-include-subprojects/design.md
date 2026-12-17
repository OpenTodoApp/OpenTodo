# Design

## D1. One synced switch in the display panel

The option is a `Switch` in the project's display panel, next to the list's other display options, shown only on the List layout of a project with at least one non-archived sub-project. It is stored as `project_prefs.sub_projects` (`kBool`, default `false`), personal like the rest of that row, also on a shared project. Missing or not a boolean reads as off. Alternatives rejected: a header toggle (one more control on every parent project's header, against the interface budget); a per-device preference (the other display options follow the person to every device).

## D2. One list, rows name their project

The project scope of the list carries the ids of every sub-project at any depth (from the sidebar's project tree, so archived projects and their subtrees are left out). The view's tasks are those open tasks whose project is in that set, and follow each write incrementally like the project's own (incremental-list-updates). Grouping, order, the query and duration filters apply to the whole list. A sub-project's task whose section is not one of the project's falls in "No section". A row whose project is not the page's shows its project, as on Today.

## D3. Sub-project rows stay, without the arrow

The Sub-projects group stays at the top for navigation; its rows offer no arrow while the option is on, so no task is shown twice. Off, nothing changes (subproject-inline).

## D4. Moves keep projects apart

A drag of a sub-project's task takes no place among the rows, and a project's own task takes no place beside a sub-project's row: a place there would give it another project's section or parent. A drop on a section header moves a sub-project's task into the project, as from an opened sub-project, with Undo. Quick add adds to the project.

## Size

A few hundred bytes in the list model; the panel body is lazily loaded.
