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

The Loop home's **Place** move lists every project without a next action, then the stalled ones, each group with its count. Each row says why it is there. A project without a next action says what it holds ("2 in Someday", "Empty") and when something in it was last done; a stalled one says how long nothing has moved ("No progress in 5 weeks"). Both say how many tasks are open and how many are from earlier.

A project without a next action has a field. Type the next step and press <kbd>Enter</kbd> to add it. To choose a task the project already holds, such as a Someday task, type a few letters of it (or press <kbd>↓</kbd> in the empty field), move to it with <kbd>↓</kbd> and press <kbd>Enter</kbd>: it leaves Someday or its later start, and **Undo** puts it back. In the weekly review, a task listed after the project's current next action also moves just above it. The weekly review's project walk does the same with <kbd>q</kbd>.

A stalled project shows its next action with **Do today**, which plans it for today. Each row's menu has **Doesn’t need a next action**, **Put in maintenance** and **Open project**; **Walk your projects** at the bottom opens the weekly review's project walk.

## Projects that never have a next step

Some projects never have a next step: a family list, a reference project. Uncheck **Needs a next action** in the project's menu (or choose **Doesn’t need a next action** in Place or the command palette) and the project is no longer listed as without a next action or stalled, in the Loop home, the weekly review and the weekly email. Its tasks still show in Next and everywhere else, and its [health](../all-projects.md#health) is unchanged. Each change offers Undo; in a shared project the owner and admins can change it.

## Waiting

**Waiting** (<kbd>g</kbd> <kbd>Shift+W</kbd>) lists everything assigned to someone else, grouped by person, and everything blocked by another open task. Look at it in the weekly review and follow up where something has stalled.

## Hide what is not now

Someday and deferred tasks stay out of Today, Upcoming and Next until they matter. You lose nothing: Someday has its own view and the review shows it once a week.
