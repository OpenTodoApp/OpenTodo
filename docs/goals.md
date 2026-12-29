---
title: Goals
summary: "Dated personal goals whose progress is derived from linked habits, projects, labels, sub-goals and optional manual metrics, with on-pace tracking, charts and optional Today and Habits trackers."
audience: user
section: Reference
specs: [goals]
screens: [goals, features/goals]
order: 52
---

# Goals

A goal is a dated target ("Run a half marathon by June", "Keep sleep above 7 hours") whose progress updates automatically from the habits, projects and labels you already track in OpenTodo, plus an optional hand-logged metric for quantities no task can measure.

## Turn Goals on or off

**Settings → Features → Goals** turns Goals on or off for your account on every device. It is off by default and independent of Habits. Off hides the Goals space and trackers without deleting any goal.

## Goals space and trackers

- **Goals space**: open from the sidebar space switch to see active goals, their progress, dates and pace, or open any goal's dashboard. Sub-goals sit under their parent in the sidebar; fold a parent with its chevron (remembered on this device).
- **Today trackers**: enable **Pin tracker to Today** on a goal to show a compact progress tracker on Today.
- **Habits overview trackers**: when both Habits and Goals are on and at least one open goal links to a habit, the Habits screen shows compact trackers for those habit-linked goals.

## How progress is calculated

- **Habits**: share of completed periods kept between the window's start and end dates, using the habit's own kept rule (no carry-over, current period excluded until it ends).
- **Projects and labels**: completed tasks divided by completed plus open tasks.
- **Metrics**: total (entries add up), latest value (towards target, up or down), or running average (periods kept above or below a threshold).
- **Sub-goals**: child goals with **Counts towards parent** enabled contribute their progress to the parent, weighted by their **Weight** like a linked item; narrowing a parent's dates clamps its sub-goals' dates to fit.

Every goal computes its weighted average (capped at 100%), compares it against elapsed time (**On pace** / **Behind pace**), plots progress vs pace, and lets you switch the window between **Week**, **Month**, **Quarter**, **Year**, and **Whole goal**. Each is the current calendar period (the week begins on your **Week starts on** setting), and the chart spans all of it. A goal with no target date reads **Ongoing**.

## Metric history

Log a value for today or an earlier date. Select an entry in the history to change its date, value or note, or to remove it.
