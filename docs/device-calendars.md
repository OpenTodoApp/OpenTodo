---
title: Calendars from your iPhone
summary: "Share calendars from the iPhone's Calendar app, such as a work account with no iCal address, so their events appear next to your tasks on every device."
audience: user
section: Guides
specs: [calendar-feeds]
screens: []
order: 65
---
# Calendars from your iPhone

<picture><source srcset="images/week-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/week-light.webp" alt="The Week calendar with timed tasks as blocks, where events from other calendars are shown beside them."></picture>

Some calendars can't be subscribed to: a work account may allow no iCal address and no sign-in from other apps, yet show in the iPhone's Calendar app. The [iPhone app](ios-app.md) can read those and share them with your other devices.

In the iPhone app, open **Settings → Integrations → Calendars → Feeds** and choose **Add calendars from this iPhone**. The first time, iOS asks to let OpenTodo read your calendars. Tick the calendars to share, grouped by account. **Busy only** sends just the times, so titles and places never leave the phone; on an [encrypted account](e2ee.md) it starts on.

The iPhone uploads 30 days back and 90 days ahead when the app opens, when a calendar changes while it is open, and during its background refresh. Your server keeps the last upload, so the events stay on your laptop while the phone is off, and the calendar views say **Calendars as of** with the time and the device once a calendar hasn't been uploaded for 12 hours. Each calendar's row in Settings shows when the phone last uploaded it. To [share one with a workspace](shared-calendars.md), choose **Edit** in its menu; everyone there sees what the phone last uploaded, and only the phone can update it.

If you turn off OpenTodo's Calendar access in iPhone Settings or remove the account from the phone, the row says so and keeps the last events until you delete it. Delete works from any device. Each calendar counts toward the subscription limit.
