# Proposal

## Why

Issue #3563: in a shared project some tasks belong to two or three people at once ("Paint the hallway" for Ben and Cleo). Today a task has one assignee, so the others either leave it unassigned, and then it shows for every member, or copy it. Personal views already hide tasks assigned to someone else; with one assignee they also hide it from the second person who should do it.

## What Changes

- **Several people on one task.** A new additive op field `co_assignees` holds the other people besides `assignee_id`, an id list written whole like `rotation`. The task's people are `assignee_id` plus `co_assignees`, without repeats. `assignee_id` stays the first person, so every client and integration that reads one assignee keeps working.
- **Everywhere "assigned to me" is asked, any of the people counts:** personal views and what derives from them (counts, badge, widgets, `today_summary`), Assigned to me, Waiting, `assigned:` filter terms, automation rule conditions, the MCP and in-app assistant reads.
- **Each person added is notified** with the existing assignment notification.
- **Departure** removes the person from `co_assignees` in the same server-authored batch that unassigns them today; when the first person leaves, the next one becomes `assignee_id`.
- **The picker, the row and the panel's Who line** show several people (design to be chosen on the workbench proposal, see design.md).
- **REST, CLI, MCP:** `co_assignees` is a task field in reads and writes, refused 409 `not_a_member` for a non-member; `create_tasks`/`update_tasks` accept a list of people.

## Out of scope

- One completion per person: one tick completes the task for everyone.
- Board columns by person, statistics and automation "assign to" actions use the first person only.
- Several people together with a rotation: a rotating task keeps one person per turn.
- CalDAV: it does not carry the assignee today and does not start now.
- Native shells: rows and widgets get their words from the web engine; no Swift or Kotlin change.

Advances no ROADMAP.md item (an evolution of task-assignment). No new route, no new environment variable, no new dependency. One additive task field. Not **BREAKING**.
