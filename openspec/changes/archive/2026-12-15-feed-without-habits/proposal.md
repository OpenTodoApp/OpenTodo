# Habits out of the task feed

## Why

GitHub issue #2989: a daily habit fills the calendar that subscribes to "Your tasks as a calendar" with an event every day. Some people track habits in OpenTodo and want only their tasks in the calendar.

## What Changes

- An **Include habits** switch under the feed URL in Settings → Integrations → Calendars → Feeds, on by default. Off, the feed leaves habits out; other tasks stay.
- `PATCH /api/v1/calendar-feeds/feed` with `{includeHabits}`; `GET` and `POST` answer `includeHabits` in `feed`.
- The choice is server data beside the feed token (like the token, never an op). Rotating or revoking the URL keeps it.

No new op field, no new environment variable, no breaking change.

## Out of scope

- A per-task or per-habit switch, or a second feed for habits only (the issue's other options).
- Calendar sync (writing tasks to a connected calendar) and the CalDAV lists.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `calendar-feeds`: the task feed can leave habits out.
