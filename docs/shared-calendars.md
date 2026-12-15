---
title: Share a calendar
summary: "Share a calendar you subscribe to with a workspace, so your family or team sees the school, the bins or the rota without subscribing themselves."
audience: user
section: Guides
specs: [calendar-feeds]
screens: []
order: 64
---
# Share a calendar

<picture><source srcset="images/week-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/week-light.webp" alt="The Week calendar with timed tasks as blocks, where events from shared calendars are shown beside them."></picture>

A calendar you [subscribe to](other-calendars.md) can be everyone's: the school, the bins, the rota.

1. Open **Settings → Integrations → Calendars → Feeds**.
2. Add the calendar, or choose **Edit** in its menu.
3. Under **Share with**, choose the workspace, and save. The choice appears once a [workspace](workspaces.md) of yours has someone else in it.

Everyone there now sees its events next to their tasks, without subscribing. They can hide it for themselves with **Calendars** in the calendar's header, and it doesn't count toward their ten.

Only you see its address, which is often all that protects a calendar, and only you can change or delete it.

It stops being shared when you choose **Nobody**, or when you leave the workspace. Calendars connected through [calendar sync](calendar-sync.md) can't be shared.

An [API token](api.md#calendar-feeds) limited to the workspace can read the calendars shared with it, and no others. That is how an app such as [OpenTodo Family](https://github.com/OpenTodoApp/OpenTodoFamily) can show them.
