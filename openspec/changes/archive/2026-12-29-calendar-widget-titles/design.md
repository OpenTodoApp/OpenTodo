# Design

## D1. The web app publishes the titles

The widget never reads tasks itself, so the publication carries them: per date, at most three items, each with the task's id, title (200 characters at most) and project colour. Order within a day: timed tasks first by time, then by priority, then by title; open tasks first, then that day's completed ones to fill up to three. `done` counts the completed tasks per date up to today, so "+N" stays right when the completed ones are shown. Locked accounts publish neither.

## D2. Two months

Titles cover the dates of this month's and next month's grids (about 84 days, a few KB). The Android widget's arrows reach five months: later months keep the dots, which `days` already covers.

## D3. Cells and chips

How many titles fit follows the widget's height: Android reads the launcher's reported height and fits up to three, none on the smallest size (dots); the iPhone's large size shows two (one in a six-week month), the medium size two. Titles appear only on the current month's days (other months' days stay muted). A chip is the title on the project's colour at a light alpha, or on the track colour without a project colour; a completed task is crossed out at 55% opacity. Colours come from layouts and `WidgetTheme` helpers only (#966).

## D4. Background opacity

Each Android widget keeps its own opacity (100, 75, 50, 25, 0) next to its theme. It scales the alpha of the surface tint, so light and dark still follow the widget's theme. RemoteViews can set a two-colour tint only from Android 12 (API 31); older versions stay solid. iOS has no such setting: the system's clear and tinted Home Screens already do it.
