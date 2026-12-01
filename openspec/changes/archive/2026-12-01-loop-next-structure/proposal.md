# Loop home and Next: structure, reasons, and projects that need no next action

## Why

GitHub issue #2400 (owner feedback before the release): the Loop home's open move floats below the stepper with no frame, "Stalled" lists bare project names without saying why, "Walk your projects" hangs under the list, and Next is a bare list with a number beside its title that nobody can read. Some projects (a family list, a reference project) never have a next step, and there is no way to say so: they are flagged as without a next action and stalled every week.

## What Changes

- **A per-project "Needs a next action" setting** (on by default), stored as the new additive project field `no_next_action` (bool, default false). Turned off, the project is never without a next action and never stalled, everywhere those are shown: the Loop home's Place move and its count, the Next step card, the weekly review's project walk and summary, the Monthly look and the weekly email digest. Its tasks stay actionable and in Next; its health is unchanged. Changed from the project menu, the command palette, the Place move and its stalled rows, each with Undo; carried by REST, the agent tools' `update_project` and project output, and the JSON export.
- **The open move is a card** below the stepper: a header with the move's icon, name, count and Close; its groups separated by hairlines; the move's way out (Open the Inbox, Walk your projects, Open Next) as the card's footer row. Every move uses it.
- **Place says why.** "Without a next action" and "Stalled" are two groups with counts. Each row holds the project, one line of facts (what it holds, the last completion, open tasks, tasks from earlier) and one-tap actions: the next-step field, or for a stalled project with a next action that action with **Do today**; a menu with **Doesn't need a next action**, **Put in maintenance** and **Open project**.
- **Next keeps its promise.** Context groups use the list group bars with their counts; the projects without a next action follow with Place's facts and field, so the missing steps are filled where the user looks; one line above the list says what it holds ("7 next actions · 2 projects without one"); the bare count leaves the header; and the empty state says why it is empty and offers the step that fills it.

No new mandatory environment variable, route or dependency. The op log format is unchanged; the new field is additive. Not **BREAKING**.

## Out of scope

- Task rows, list group headers and the page header (other workstreams own them); the phone UI's own screens.
- A per-user (personal) version of the setting: it describes the project, like its flow, so it is shared.
- Showing more than one next action per project in Next (method-views keeps one per project).
- The CLI's `ot projects` table and the Markdown vault key: they keep the field as stored and show nothing new.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `method-views`: projects that need no next action are never flagged; Next's grouping, summary and empty states.
- `open-loops`: the Loop home's open move as a card; Place's facts and actions.
- `project-organization`: the "Needs a next action" setting.
