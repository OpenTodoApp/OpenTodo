# Proposal

## Why

A habit can have its own colour (habits-polish D5), and the Habits screen, the habit page and Today's cards all draw it in that colour. In the Calendar the same habit is drawn in its project's hue, or in the neutral hue without a project, so it looks like a different thing (issue #3002).

## What Changes

- Under Colour by Project, a habit with its own colour SHALL take that colour in the Calendar (its block, its projections, its Month and Plan rows), as a task takes its project's. Without one it keeps its project's hue, as today.
- Colour by Label and Colour by Priority keep their meaning: a habit is coloured by its labels or its priority there.
- A habit's later reminder times are not drawn as more calendar entries: a reminder is not an occurrence, and a habit stays one entry at its due time (decided with the maintainer for #3002).

## Out of Scope

- Occurrence records already done carry no habit colour of their own and keep the project's hue.
- Any data, sync or API change: `habit_color` already exists.

## Capabilities

### Modified Capabilities

- `time-blocking`: "Colour by" names the habit's own colour.
