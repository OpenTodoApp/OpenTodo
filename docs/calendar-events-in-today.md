---
title: Calendar events in Today
summary: "Show the day's appointments from your subscribed calendars above Today's tasks: turning it on, what the agenda shows, and how it works offline."
audience: user
section: Guides
specs: [today-agenda, calendar-feeds, task-list-presentation]
screens: []
order: 23
---
# Calendar events in Today

<picture><source srcset="images/today-agenda-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/today-agenda-light.webp" alt="Today with a birthday chip and four timed events from a subscribed calendar above the list of tasks."></picture>

If you subscribe to [other calendars](other-calendars.md), Today can show the day's appointments above your tasks, so one page gives you the whole day.

## Turn it on

Open Today's **More actions** menu (the <kbd>⋯</kbd> button in the header, or the bar's menu on a phone) and choose **Show calendar events**. **Hide calendar events** in the same menu turns it off again.

It's off until you turn it on. Your choice is saved with your account, so it follows you to your other devices, and it works offline like any other change.

The item only appears once you have at least one subscribed calendar, which needs [calendar feeds](calendar-feeds.md) turned on for the server.

## What the agenda shows

The agenda sits between the quick add and your first task:

- All-day and multi-day events come first, as chips.
- Timed events follow in the order they start, each with its time, title, the calendar's colour dot and its location.
- Events marked as *free* in their calendar are drawn as an outline only, as in Day and Week.
- Events that have already ended today are dimmed.

Click an event, or Tab to it and press Enter, to see its time, location and calendar. Events are read-only, as everywhere in OpenTodo; edit them in their own calendar app.

On a day without events, nothing is shown. Events of a calendar you disabled under **Settings → Integrations → Calendars → Feeds** never show. A calendar you unticked under the **Calendars** button of Day and Week stays hidden here in that workspace; **Show calendar events** in that menu, which hides every calendar on one device, doesn't change Today.

## Hide one event

To keep an event off Today without hiding its whole calendar, open it and choose **Hide from Today**. For a repeating event, choose **Hide this one** or **Hide all in this series**. It stays on the calendar and still counts as busy. **Undo** brings it back, and **Show hidden events** in Today's **More actions** menu brings back everything you hid. Hidden events are remembered on this device only.

## In Upcoming

Upcoming has the same choice, in its own **More actions** menu, next to **Show repeating occurrences**. It is off until you turn it on, saved with your account, and separate from Today's choice.

Each day then lists that day's events above its tasks: all-day events as chips, then timed events with the time, title, colour and location. They stay read-only, and they are not part of the day's task count. A day that only has events still gets its heading, through the last day Upcoming lists (up to 92 days ahead). Upcoming's filter does not hide them. Calendars hidden with the **Calendars** button are hidden here too. Offline, the list ends with **Calendars as of** and the time of the last refresh.

## Offline

Today uses the events your device keeps for Day and Week, so the agenda shows offline too, as of the last refresh. It then ends with **Calendars as of** and the time of that refresh. Online, Today refreshes the events when they are more than ten minutes old.
