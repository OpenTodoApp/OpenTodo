# Proposal

## Why

A new user (December 2026) parked a task in Someday, and planned another for Next month, and still found their subtasks in Anytime. The same happened when the task was blocked by another one. Anytime is the list of things that can be done whenever there is time; a step of work that is parked, deferred or waiting is not one of them. A project's list already puts the whole subtree in Later when its top-level task is deferred or parked (`subtasks` "Subtasks in a project's Later group"), so Anytime disagrees with the project the subtask lives in.

The maintainer chose "always" over a setting: the subtasks follow the parent in Anytime, with no new preference and without touching their own fields.

## What Changes

- **Anytime follows the parent.** An open subtask SHALL be out of Anytime while its parent, or any open task above it, is not available now: parked in Someday, starting after today, planned for a time sector whose period has not begun (Next week, Next month, Next quarter or later), or blocked by an open task. It comes back by itself when that ends. A parent in This week, This month, This quarter or a carried sector has begun, so its subtasks stay.
- **Nothing is written.** The subtasks keep their own start, sector, dates and blockers; the rule is derived on each device from synced rows, offline too.
- **The same rule everywhere Anytime is read:** the app's Anytime list (web and native screens, which use the web engine), the on-device assistant, the agent tools' `list_tasks` view `anytime` and `opentodo://views/anytime` (MCP and the REST agent routes) and `ot list --anytime`. The web app and the server run one shared set of vectors (`web/src/lib/heldBack.vectors.json`).
- **The parent itself** is decided as before: a blocked top-level task with no date stays in Anytime, dimmed, and its subtasks wait under it out of the list.

Not **BREAKING**: no op field, route, setting or environment variable.

## Out of scope

Today, Upcoming, Someday, the sidebar counts and filters keep deciding per task (a subtask with its own date stays in Today and Upcoming). A setting to turn the rule off. Following a parent's do-on date or deadline. Anytime's First task per project (it lists top-level tasks only).

ROADMAP item advanced: none (an enhancement after user feedback).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `subtasks`: subtasks follow their parent in Anytime.
- `mcp-server`: the `anytime` view follows the same rule.
- `cli-client`: `--anytime` follows the same rule.
