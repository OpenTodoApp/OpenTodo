# Tasks that follow a calendar event

## Why

Some tasks exist because of an event: "Prepare the slides" for Thursday's meeting, a packing list for a trip. When the event moves in the calendar, those tasks have to be found and moved by hand, which is slow and easy to forget (#3557). OpenTodo already reads the events of subscribed and connected calendars on the server and shows them in Day, Week and Month, but a task cannot say which event it belongs to.

## What Changes

- **A task can be linked to one event** of a calendar the server reads (a subscription or a connected calendar). The link is two new task fields, `event_link` (an opaque id of the event, stable when the event moves) and `event_at` (the event's start when the task's dates were last aligned with it). Both are written through the op log and are additive.
- **The task follows the event.** When the server stores a calendar whose linked event now starts at another time, it shifts the task's do-on date (and its time, when both have one) and its dated start by the same amount, and records the new `event_at`, through ops on a reserved device `event:<subscription>`. History says the change came from "a calendar event". A done, deleted or repeating task never moves.
- **Nothing happens when an event is missing.** An event that is deleted, moved out of the cached window or hidden never changes a task; the task's panel says "Event not found".
- **Variant A, chosen by the maintainer (2026-12-26): linking starts from the event.** The event popover in Day, Week, Month and Today gains an "Tasks" section that lists the tasks linked to it and an "Add task" action, which creates a task in the workspace's Inbox due on the event's day, already linked. The task panel gains an "Event" line under When with the event's name and time, a Same day / Day before choice that sets the do-on date relative to the event, and "Unlink". List rows do not change.
- Server: every cached event is served with its `link`; a migration stores whether an occurrence belongs to a repeating series.

Out of scope: the event's name on list rows (a later change, if the panel and the popover are not enough); linking from the date picker (variant B) or by dragging onto an event (variant C); events of calendars only on the phone (device calendars); several events per task; following an event's end or duration; moving an event when its task moves.

Advances ROADMAP.md "Calendar": tasks and events planned together. No new environment variable; the op log change is additive (no **BREAKING** change).
