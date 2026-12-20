---
title: Other calendars in Day and Week
summary: "Subscribe to a Google, Outlook, Apple, Fastmail or Nextcloud calendar so its events appear next to your tasks: the steps per app, refreshing, what you see, and the limits."
audience: user
section: Guides
specs: [calendar-feeds]
screens: []
order: 64
---
# Other calendars in Day and Week

<picture><source srcset="images/week-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/week-light.webp" alt="The Week calendar with timed tasks as blocks, where events from subscribed calendars are shown beside them."></picture>

With [calendar feeds](calendar-feeds.md) turned on by the server owner, you can subscribe to up to ten of your other calendars. Their events are read-only; they show your real free time while you plan.

Calendars of an account connected through [calendar sync](calendar-sync.md) refresh within minutes.

## Subscribe to another calendar

1. Copy the calendar's iCal address from its app:
   - **Google Calendar**: Settings → the calendar → *Integrate calendar* → **Secret address in iCal format**.
   - **Outlook**: Settings → Calendar → Shared calendars → *Publish a calendar* → the **ICS** link.
   - **Apple iCloud**: Calendar → the calendar's share button → **Public Calendar**, then copy the `webcal://` link.
   - **Fastmail and Nextcloud**: the calendar's *Share* or *Export* menu offers an iCal or `.ics` address.
2. Open **Settings → Integrations → Calendars → Feeds** and choose **Add calendar**.
3. Paste the address (`webcal://` works too), with a name and a colour if you like.

The server fetches the calendar straight away and then on its own schedule: as often as the calendar asks (between every 30 minutes and once a day), and every hour by default. **Refresh now** in a calendar's menu fetches it at once.

Each calendar's row shows its last refresh, or the error and the last success when fetches fail. A failing calendar is retried less often, up to every six hours. **Disable** stops fetching it and hides its events. **Delete** removes it everywhere. You can [share it](shared-calendars.md).

### What you see in Day and Week

- Timed events are drawn as blocks in the calendar's colour, next to your task blocks. When a task and an event overlap, both get the overlap marker.
- All-day and multi-day events appear as chips above each day's unscheduled lane.
- Events marked as *free* in their calendar are drawn as an outline only, so the slot still reads as free.
- Busy events count toward a day's total in the [Plan](calendar-views.md#plan-the-next-two-weeks), and in Day, Week and Month with [Count meetings in capacity](time-blocking.md#adjust-the-grid) on: overlaps once; free, all-day and hidden events never.
- Events can't be moved or completed; click one, or Tab to it and press Enter, for its details.
- [Month](calendar-views.md#see-the-month) lists them after a day's tasks; [Quarter](quarter-calendar.md) marks their days with a ring.

The **Calendars** button opens a menu: **Show calendar events** hides or shows every calendar on this device, and below it you untick a calendar to hide it in the current workspace, on all your devices. New calendars show everywhere; hidden ones still count as busy for the assistant's free time. On a phone these are in the page's menu. Today can list events too: [Calendar events in Today](calendar-events-in-today.md).

Events are cached on each device, so they show offline as of the last refresh, with **Calendars as of** and the time in the toolbar; days not loaded yet show none.

### Limits

- Up to 10 calendars per person.
- A calendar may be up to 32 MB; events from 30 days back to a year ahead are kept, up to 5,000. Larger: [calendar sync](calendar-sync.md).
- Repeating events are expanded on the server. A repeat rule OpenTodo doesn't understand shows its first occurrence only, and the calendar's row gets a warning. A calendar too slow to expand keeps the occurrences found so far, with a warning.
- **Refresh now**, adding a calendar and changing its address count toward 12 fetches per person per hour.
- Calendars on a private network (your NAS, a home server) are refused unless the server owner allows private network targets for [webhooks](webhooks.md#private-network-protection).
