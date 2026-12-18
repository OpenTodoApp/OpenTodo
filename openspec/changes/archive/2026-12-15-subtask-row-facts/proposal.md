# Subtask dates and labels in a task's Subtasks

## Why

GitHub issue #2791: in a task's details, the Subtasks list shows each subtask's title only, so a person has to open every subtask to see when it is due and how it is labelled. The list rows already show these facts for parent tasks.

## What Changes

- In the Subtasks list of the task panel, the task page (desktop and phone) and an expanded row, an open subtask shows its do date (the list row's words and due-ladder tone) and, from 768 px, its labels (the first chip, then "+n") after its title; on a phone the date alone. A subtask without them shows nothing more; a completed subtask stays a quiet line.

Always shown, not a view setting: two set facts, only when set, in the row's own words (interface guide: no option where a layout will do).

No new op field, route or environment variable.

## Out of scope

- Other subtask facts (deadline, estimate, assignee, priority already shows as the ring).
- A display option to turn the facts off.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `subtasks`: a task's Subtasks list shows each open subtask's date and labels.
