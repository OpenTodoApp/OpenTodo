# Unfinished and In Progress views

## Why
The sidebar only grouped tasks by completion state with **Completed**, leaving open work split between projects and dates.

## What Changes
- Add **Unfinished** and **In Progress** as primary sidebar destinations before **Completed**.
- **Unfinished** lists open tasks whose required completion date (`deadline`) is before today.
- **In Progress** lists every other open task: no deadline, or a deadline of today or later.
- **Completed** keeps its behavior; the three views do not overlap and together cover every task shown by the app.
- Sidebar counts for Completed, Unfinished and In Progress add up to the visible task count.
