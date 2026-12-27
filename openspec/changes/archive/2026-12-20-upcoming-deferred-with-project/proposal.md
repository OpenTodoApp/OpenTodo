# Upcoming lists a deferred task with a do-on date, project or not

## Why

GitHub issue #3208: a task with a start date and a later do-on date was listed in Upcoming under its do-on date without a project, but vanished from Upcoming once it was put in a project; its only place left was the project's Later group, folded by default. The exemption added for #2731 covered tasks without a project only. Upcoming is a list by date, so whether a task has a project should not decide whether it is there.

## What Changes

- A deferred task with a do-on date after today is listed in Upcoming under that date, with a project or without. It stays in its project's Later too, and out of Today, Anytime and the counts until its start.
- A deferred task without a do-on date is unchanged: without a project it is listed under its start date; with a project it is in Later only.

No new op field, no route, no environment variable.

ROADMAP.md: none (a bug fix from an issue).

## Capabilities

### Modified Capabilities

- `start-dates`: Deferred tasks.
