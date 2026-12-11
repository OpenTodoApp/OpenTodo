## Why

A task in a calendar slot shows the slot's start in the row's time column, so that Today "reads in calendar order" (calendar-slots design D8). The Due date order doesn't use that start, though: a slotted task has a date without a time, so it sorts among the day's untimed tasks by priority and manual order. Upcoming can then list a 13:30 slot's tasks above an 08:00 slot's tasks, under the times they show. See [#2608](https://github.com/OpenTodoApp/OpenTodo/issues/2608).

## What changes

When Today or Upcoming is ordered by Due date, a task shown in a slot sorts as if it were due at the slot's start, ascending or descending. The task is not changed: no time is written and no field is added. Manual order keeps the user's order; tasks it has not placed fall back to the same Due date order.

## Scope

- In: Today's and Upcoming's Due date order, and the Due date fallback of their Manual order.
- Out: which part of the day a slotted task is grouped under with day parts on (it stays in the part of its own fields), other orders (priority, created, title, fields), filters and project lists, and the calendar views, which already draw slots at their start.

Advances the shipped [`calendar-slots`](../../../ROADMAP.md) row. No new setting, op field, route or dependency.
