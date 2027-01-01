---
title: Tasks that follow an event
summary: "Link a task to a meeting or a trip in your calendar so it moves when the event moves: adding one from the event, the day before, unlinking, and the limits."
audience: user
section: Guides
specs: [event-linked-tasks, calendar-feeds, calendar-sync]
screens: []
order: 65
---
# Tasks that follow an event

<picture><source srcset="images/event-tasks-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/event-tasks-light.webp" alt="The Week calendar with a meeting's details open, listing two tasks for the meeting and a field to add another."></picture>

Some tasks exist because of an event: preparing the slides for Thursday's meeting, packing for a trip. Link them to the event and OpenTodo moves them when the event moves.

## Add a task for an event

1. Open the event in Day, Week, Month or Today's agenda.
2. Under **Tasks**, type the task and press Enter.

The task goes to the Inbox, due on the event's day, and the event lists it. Open the task from there.

A task you already have: type a few of its words and choose **Link** under the field. It moves to the event's day, keeping its time, and follows the event from then on.

## The day before, or another day

The task's panel shows the event under **When**. Choose **Same day** or **Day before**, or set any other date as usual: the task keeps that distance from the event.

## When the event moves

When the event moves to another day, the task moves by as many days. When it moves to another time and the task has a time too, the task's time moves with it. The move happens when OpenTodo next reads that calendar, so within the calendar's refresh interval, and it shows in the task's history as made by *a calendar event*.

Nothing happens to a task that is done or repeats. If the event is deleted, the task stays where it is and its panel says **Event not found**.

**Unlink** in the task's panel keeps its dates and stops it following the event.

## Limits

- Events of [subscribed calendars](other-calendars.md) and of [connected calendars](calendar-sync.md) only. Calendars that are only on your phone are not read by the server, so their events cannot be followed.
- One event per task. Only the event's start counts: a longer meeting does not move the task.
- A repeating event: the task follows the one occurrence it was added from.
