# Design

## Context

The Loop home (open-loops "Loop home") is a Next step card, the five moves as a stepper, the pulse line and the open move. The open move is a heading with a hairline and loose groups. Place lists projects without a next action with a field each, then stalled projects as bare names, then a ghost "Walk your projects" button. Next (method-views "Next view") lists each project's next action under faint context headings, with the count of rows beside the title. The rules (`web/src/lib/method/rules.ts`, Go port `internal/digest` `WithoutNextAction`) already mute Areas and projects in maintenance.

## Decisions

### D1. A shared, additive project flag `no_next_action`

`project.no_next_action` is a bool, default false, declared once in `internal/sync/ops.go` `Schema` (generated client types and fixture). It is not content, never encrypted, shared with the project's members and written by those who may change the project's other fields (owner and admins), as `flow_mode` and `status` are. Sync converges it by last writer wins like any field; offline, the write applies locally at once.

The UI names it positively: **Needs a next action**, a check item that is on while the field is false. A stored `false` is the default, so older rows and older clients need nothing.

Rejected:
- *Reuse Maintenance*: it means "low burn for a while", turns the health word into Maintenance and changes the project's lead line. A family list is not on low burn; it simply has no next step.
- *Tell people to use the Area flow*: it changes how the project flows and reports progress, and areas are still marked stalled.
- *A personal preference (`project_prefs`)*: whether a project has next steps is a fact about the project, the same for every member, like its flow.
- *A string mode (`next_action: "optional"`)*: one bool is enough and reads plainly in REST and the agent tools.

### D2. What the flag mutes

A project with `no_next_action` true is never without a next action and never stalled: the same places as maintenance (Loop home Place and its count and the Next step card, the weekly review's walk and summary, the Monthly look, the weekly digest). Its tasks stay actionable and in Next, its health and lead line are unchanged. Both rules read it in one place (`MethodRules.needsNextAction` / `stalled` on the device, `WithoutNextAction` on the server), checked by new cases in the shared vectors `internal/digest/testdata/next_action_fixture.json`.

Muting stalled too follows the owner's ask ("not flagged as stalled/without next action"): a project with no next step is expected to sit still.

### D3. Where it is set

- The project menu (page header, sidebar, All projects row menu) through `projectMenuGroups`, next to Flow and maintenance; under Simple lists only while it is off, so it can be turned back (as Flow and maintenance).
- The command palette: "Project "<name>": Doesn't need a next action" / "Needs a next action".
- The Place move: each row's menu, and each stalled row's menu.
- Each change is one op with an Undo toast ("<name> doesn't need a next action" / "<name> needs a next action again").
- REST accepts it on create and patch (a bool, refused otherwise by the schema kind) and every representation carries it (`false` when unset). The agent tools' `update_project` accepts it and project output carries it.

### D4. The open move as a card

The open move renders in a `Card` with `padding="none"`, as the weekly review's step card does: a header (the move's icon on the raised surface, its name, its count or "n left", Close), a body whose groups are separated by `border-soft` hairlines, and a footer row with the move's way out (an anchor with an arrow at the end, full width, hover tint). Every move uses the same frame, so Catch, Clarify, Place, Do and Review look alike. Below 768 px the move is already its own page; there the frame drops its border (the page is the surface) and keeps the footer row.

Rejected: *cards per group inside the move* (boxes in boxes; the design system separates with hairlines). *A sunken well* (wells are for board columns).

### D5. Place says why, and acts

Two groups, each with a heading and its count: **Without a next action** and **Stalled** (a project that is both is listed once, in the first group, with "Stalled" in its facts). Every row: the project link, then one line of facts at the metadata size, then its actions.

Facts, computed on the device by `placeFacts` in `web/src/lib/method/rules.ts` (pure, tested):
- what the project holds when nothing is actionable: "2 in Someday", "Empty";
- the last completion: "Nothing done since <date>" (day and month), or "Nothing done yet";
- "n open" and "n from earlier" (tasks whose do-on date is before today; the interface guide's word, never "overdue").

Actions:
- without a next action: the existing field (add or choose a task, choose-next-action), unchanged;
- stalled with a next action: its title and **Do today**, which plans it for today (one due edit with Undo, the same write as Schedule → Today);
- every row: a menu with **Doesn't need a next action** (owner and admins), **Put in maintenance** (owner and admins) and **Open project**.

Rejected: *a badge per reason*: four pills per row break "LabelChips are the only pills of a row" and read as noise; one line of facts reads like the rest of the app.

### D6. Next

- Context groups render through `ListGroupHeader` (the group bar every list uses) with the group's count, so Next looks like Today and Upcoming. Rows are unchanged.
- After them, the group bar **Without a next action** with its count, and the same rows as Place (`placeRows.tsx`: project, facts, next-step field, menu). The page that promises the next step of every project now offers to fill the missing ones where the user is looking, instead of an empty page or a link away.
- One line above the list, at the metadata size: "n next actions" and, when some project has none, "· m projects without one", a link that moves the focus to the first of their fields. That is the second of the two chrome rows the interface budget allows, so the page header carries no count (only the method link, as before).
- Empty state (one sentence, one action, task-list-presentation "Empty views"), only when nothing at all is listed: no working project → "No projects yet." with **Open Projects**; otherwise "Nothing to do next." with **Walk your projects**.

Rejected: *group by project*: every project gives one row, so each group would hold one task. *A stat tile row*: three tiles for two numbers is chrome, not content. *Only a link to Place*: it sends the user away from the page that should answer "what next?".

## Interface budget

Loop home: unchanged chrome (header, card, stepper, pulse); the move is content. Next: header plus one summary line, 2 rows above the first item. No new task properties, sidebar destination, scroll region or shortcut.

## Data model impact

One additive project field, `no_next_action` (bool, default false). No rename, no removal, no new entity. Exports carry it as stored.

## Dependencies, size and memory

None added. The Place and move code stays in the lazy move chunks; the first-load bundle grows only by the menu item and palette command strings.

## Risks

- A project whose members disagree: last writer wins, as with flow; the toast offers Undo.
- Older clients ignore the field and keep flagging the project until updated; the server digest reads it at once.
