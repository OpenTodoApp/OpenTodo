# Design

## D1 Written like the app writes them

Every new entity goes through the seeder's `create`/`write` (ApplyStrict, server ops), like the rest of the sample data.

- A note writes `title`, `description` (Markdown), `project_id`, `labels`, `position`, `created_at` and `deleted_at`, like `create_note`; devices fold the Markdown into `notes_doc`.
- A habit is a recurring task with `habit: true` due today. Each kept day is a completed occurrence record with the id `OccurrenceID(series, day)`, completed on that day: what completing that day's occurrence writes, without walking the series day by day. A record writes only the fields that differ from their defaults (title, position, series_id, occurrence_date, due, completed_at, created_at, the part of the day), since a new entity reads every other field as its default.
- The routine is the `waiting-follow-up` starter with its choice filled with the sample `waiting` label, enabled, personal.
- People: `user_prefs` `me` gets `habits: "on"` and `people: "on"` (Habits was off on the demo: it turns on by itself only for an account that holds an open habit); persons and one circle are personal entities; the person link has the id `NameID("person-link", person:task)` as on devices.

## D2 Size

The seed grows from about 650 to 1,050 ops, and a sandbox from about 505 KB to 815 KB in the database (measured after `VACUUM`, ten sandboxes). Most of it is the habits' 25 kept days, kept to what shows a streak and a week with gaps. 500 live sandboxes take about 400 MB, under the default 1 GB limit. The seed is not charged to the visitor's budget.

## Data model

No new fields or entities.
