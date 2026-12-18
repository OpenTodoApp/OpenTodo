---
title: Calendar feeds
summary: Show your other calendars next to your tasks in the calendar views, and subscribe to your tasks from Google Calendar, Outlook or Apple Calendar.
audience: user
section: Guides
specs: [calendar-feeds, calendar-event-edits]
screens: [settings/calendar-feeds, features/calendar]
order: 63
---
# Calendar feeds

<picture><source srcset="images/week-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/week-light.webp" alt="The Week calendar with timed tasks as blocks, where events from subscribed calendars are shown beside them."></picture>

Calendar feeds work in both directions:

- **Other calendars in OpenTodo.** Subscribe to the iCal address of a Google, Outlook, Apple, Fastmail or Nextcloud calendar, and its events appear next to your tasks in [Day, Week, Month and Quarter](calendar-views.md). You see your real free time while you plan.
- **Your tasks in your calendar app.** Create a private feed address, then subscribe to it from Google Calendar, Outlook or Apple Calendar. Your dated tasks show up there as events.

Both directions are read-only: subscribed events can't be edited in OpenTodo ([connected ones](calendar-sync.md#edit-your-calendars-events) can), and calendar apps can't change your tasks. For two-way sync with the calendar you use (iCloud, Fastmail, Nextcloud or Google Calendar), use [calendar sync](calendar-sync.md): moving an event there moves the task. For to-do apps that speak CalDAV, use [CalDAV](caldav.md).

Calendar feeds are off until the server owner turns them on under **Settings → Integrations → Calendars → Feeds**. The server fetches the calendar addresses itself; private network addresses follow the owner's webhooks setting.

## Subscribe to another calendar

Copy the calendar's iCal or `webcal://` address from its app (or [use your iPhone](device-calendars.md)), then open **Settings → Integrations → Calendars → Feeds**, choose **Add calendar** and paste it, with an optional name and colour. The server fetches the calendar straight away and then on its schedule, and its events appear beside your tasks. [Other calendars in Day and Week](other-calendars.md) has the steps for each calendar app, what the events look like, how refreshing works, and the limits.

### Exchange on-premises

Outlook on the web on your own Exchange server refuses non-browser requests with error 400. When a calendar answers 400, 403 or 406, OpenTodo retries once as a desktop browser and keeps doing so for that calendar. If **http_400** stays, check the calendar is still published.

`X-ENTOURAGE_UUID` metadata is ignored during refresh.

## Your tasks as a calendar

In **Settings → Integrations → Calendars → Feeds**, under **Your tasks as a calendar**, choose **Create feed URL**. The address is shown **only once**, so copy it right away. Then subscribe to it:

- **Google Calendar**: *Other calendars* → **+** → **From URL**.
- **Outlook**: *Add calendar* → **Subscribe from web**.
- **Apple Calendar**: **File → New Calendar Subscription**.

The feed holds your open tasks due from 30 days ago to a year ahead, including tasks in projects shared with you, not those in archived projects, nor [habits](recurring-and-reminders.md#track-a-habit) once you turn off **Include habits**. Repeating tasks repeat in the calendar app too. A task with a time and an estimate becomes an event of that length. A task with a time but no estimate becomes a 30-minute event, and a date-only task becomes an all-day event. A multi-day task becomes one all-day event over its days. Calendar apps refresh subscriptions on their own schedule.

### Rotate or revoke

Anyone with the address can read its tasks, so treat it like a password.

- **Rotate** creates a new address. The old one stops working at once, so calendar apps need the new address.
- **Revoke** turns the feed off.

The panel shows when the address was created and last fetched.

## End-to-end encryption

With [end-to-end encryption](e2ee.md) on, the server can't read your task titles. In the task feed they appear as "Encrypted item". Dates and times are still correct. Events from your other calendars are stored unencrypted on the server, like any other data the server fetches for you.

## On the demo

The public demo refuses calendar feeds, both subscriptions and the task feed, because they make the server fetch arbitrary addresses. See [Demo instance](self-hosting/demo.md).
