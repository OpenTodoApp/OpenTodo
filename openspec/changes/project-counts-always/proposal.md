# Project counts always visible

## Why
Project rows in the sidebar only showed their open-task count on hover or while selected, so a project with `0` open tasks was indistinguishable from a project whose count was hidden.

## What Changes
- Project rows in the sidebar tree (and pinned project favourites) show their open-task count at rest, including `0`.
- The count stays visible after the pointer leaves the row; the row's **⋯** menu appears beside it on hover instead of covering it.
- The optional "Every list" sidebar-counts preference still controls labels, saved views and favourites; project rows always show their count.
