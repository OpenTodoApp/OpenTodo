# Design

## Context

Anytime is derived: an open task with no do-on date, deadline, start or sector, whose parent is not planned or blocked, in a project that is not archived. The rule exists in the web app (`listGroups.ts`), in the on-device assistant (`assistantDevice/read.ts`), in the assistant tools and in `ot`. Projects already carry a setting of the same nature, `no_next_action` ("a family list, a reference project").

## Decisions

### D1. A field of the project, shared by its members

`project.out_of_anytime` (boolean, false by default). It says what the project is, a list to keep, so it lives beside `no_next_action` and `reusable`, is written by the owner and admins, and holds for every member: a household sets it once. Every surface already reads the project row, so the API, the assistant tools and `ot` follow it with no extra read.

The alternative was a personal choice in `project_prefs`, like Notify me of changes. Each member would have to make it, and the API and `ot` do not read those rows. It stays possible later as an addition.

### D2. Sub-projects follow

A project is out of Anytime when its own field is true or that of any project above it, so "Shopping" with a sub-project per store needs one choice. Nothing is written on the sub-projects. A deleted or missing parent ends the path; a cycle ends where it closes. In a sub-project that follows, the menu item is unchecked and disabled, and says which project decides.

The rule is `outOfAnytime(projects)` in `web/src/lib/anytimeProjects.ts` and `inbox.OutOfAnytime` in Go, with shared vectors (`anytimeProjects.vectors.json`).

### D3. What Anytime means

The filter applies to Anytime's open tasks, its Completed group and First task per project, with its line about projects without a next action. The weekly review and the digest keep their own rule ("Needs a next action"). `list_tasks` and `ot list` leave the project out with `anytime`, except when the call names a project: then its undated tasks are listed, as for an archived project.

### D4. The menu item

"Show in Anytime", a check item among the project's settings, checked by default, in every mode: the people who need it often use Simple lists. One op with Undo. The command palette lists it from the same menu.

## Interface budget

One more item in the project menu; no chrome above a list, no task property, no sidebar destination, no scroll region, no shortcut. It uses the menu's check item (as "Needs a next action"), no new pattern or screen, so there is no workbench proposal.

## Data model

One additive boolean on `project`, false when missing; no migration. It is not content, so an encrypted account stores it in plain form like `no_next_action`. No dependency, no effect on image size or memory.
