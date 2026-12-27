# Proposal

## Why

Issue #3734: many tasks wait on people who don't use OpenTodo: the plumber who has to call back, a colleague who owes a document, a friend who has the drill. Today a task can only be assigned to a member of a shared project, and Waiting lists only tasks assigned to members or blocked by another task. For anyone else the name goes in the title or a label, and nothing collects what is waited on per person. GTD apps (Mindwtr, OmniFocus with tags) let a task say "waiting on Ana".

## What Changes

- **A person outside the app on a task.** Two additive op fields: `waiting_on`, a name the user types (content, encrypted with the title under end-to-end encryption), and `waiting_since`, the day it was set.
- **Inside Assignee (C · Dentro "Chi").** The assignee picker lists the members and, under "Not in the app", the names already used; a typed name can be added. Picking one makes the task wait on them and takes the members off; picking a member, Unassigned or clearing ends the wait. A personal task reaches it from the Add menu ("Waiting on someone"), beside "Show in Assigned to me".
- **Rows and the task panel** say who and how long: "Marco · 3d" on desktop, phone and native rows (the same row fact), "waiting on Marco · 3d" on the panel's Who line.
- **Waiting** lists these tasks under the name, alongside the members, and they are not next actions.

## Out of scope

- Contacts from the address book (iOS Contacts, CardDAV), in either direction: issue #3735, studied separately, not started.
- Several outside people on one task, or an outside person together with members.
- Notifications, emails or invitations to the person: OpenTodo never contacts them.
- A filter term, quick-add word, REST/MCP arguments and CalDAV mapping for the name: later, if asked.
- A rotating task: it takes turns among members, so it waits on nobody outside.

Advances no ROADMAP.md item (an evolution of task-assignment and the Waiting view). No new route, no new environment variable, no new dependency. Two additive task fields. Not **BREAKING**.
