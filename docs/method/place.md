---
title: Place
summary: The third move of Open Loops - give every item exactly one home - a project, a date, Waiting or Someday - so you always know where to look.
audience: user
section: Open Loops
specs: [start-dates, task-dependencies]
screens: [method/place]
order: 4
---
# Place

Give every item one home. When each task lives in exactly one place, you know where to look, and anything not in front of you can safely be ignored.

## The homes

| If the item | Place it | How |
| --- | --- | --- |
| belongs to an outcome with several steps | a project | <kbd>m</kbd> in triage, or the project chip |
| must happen on a day | Scheduled | give it a due date (<kbd>s</kbd> in triage) |
| cannot start before a day | Later | a start date (<kbd>Shift+N</kbd> in a list) |
| waits for someone or another task | Waiting | assign it (<kbd>a</kbd>) or set **Blocked by** (<kbd>b</kbd>) |
| is a maybe | Someday | <kbd>y</kbd> in triage, <kbd>n</kbd> in a list |

The full list, with the screen for each, is in [Places](places.md).

## Projects without a next action

The weekly review's project walk shows every project that is due, one card at a time, with whether it has a next action and whether it has stalled. Anytime with **First task per project** says how many projects have none: choose that line to list them below the next actions, each with **Add next step**.

On a project's card, <kbd>q</kbd> adds the next step. To choose a task the project already holds, such as a Someday task, focus the empty field to list the project's open tasks (or type a few letters of it), move to it with <kbd>↓</kbd> and press <kbd>Enter</kbd>: it leaves Someday or its later start, and a task listed after the project's current next action moves just above it. **Undo** puts it back.

## Projects that never have a next step

Some projects never have a next step: a family list, a reference project. Uncheck **Needs a next action** in the project's menu (or choose **Doesn’t need a next action** in the command palette) and the project is no longer listed as without a next action or stalled, in the weekly review, Anytime's count and the weekly email. It has no next action either: **First task per project** in Anytime leaves it out, and its review card has no Next action line. Its tasks still show everywhere else, and its [health](../all-projects.md#health) is unchanged. Each change offers Undo; in a shared project the owner and admins can change it.

## Waiting

**Waiting** (<kbd>g</kbd> <kbd>Shift+W</kbd>, on the Views page) lists everything assigned to someone else, grouped by person, and everything blocked by another open task. It also lists tasks waiting on someone who doesn't use the app, under their name: type the name in the task's assignee picker and press <kbd>Enter</kbd>, or in a personal project choose **Waiting on someone** in the task's **Add** menu. The row reads "Marco · 3d"; assigning a member clears the name. Look at it in the weekly review and follow up where something has stalled.

## Hide what is not now

Someday and deferred tasks stay out of Today, Upcoming and Next until they matter. You lose nothing: Someday has its own view and the review shows it once a week.
