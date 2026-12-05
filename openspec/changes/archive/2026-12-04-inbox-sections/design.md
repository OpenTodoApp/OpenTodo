# Design: inbox-sections

## D1. An Inbox section has the empty project id
`section.project_id` is a kID with the default "". The server's scope resolver already places a project child with an empty project id in the author's personal scope (`internal/sync/scope.go` `scopeOfProject`), exactly where Inbox tasks live, so an Inbox section needs no schema change and is never shared. The client treats a task's `null` project and a section's "" as the same home (`homeOf` in `lib/sections.ts`).

## D2. The Inbox reuses the project list's section grouping
`useListModel` names the list's section home: the project, "" for the Inbox, none elsewhere. Section rows, folding (collapsed keys under ""), the drop targets, the section add row and "+ Add section" all take that home. The Inbox's own Group by gains Section, the default: with no sections the grouping falls through to the plain tree, so nothing changes for anyone who has none. Flow is a project's idea, so an Inbox section offers none, and the Inbox has no board.

## D3. Membership is display only
As for projects, `effectiveSection` decides where a task shows: its section when that section is live and in the same home. A task that leaves the Inbox keeps `section_id` and simply shows without it, and the end of an Inbox section is worked out over the tasks without a project.
