---
title: "Settings: How you work"
summary: The Today, Tasks, Features, Notifications and Capture sections of Settings, and Language and region, with the start view, date formats, keyboard, quick add, voice and email to task.
audience: user
section: Guides
specs: [date-time-preferences]
screens: [settings/today#today, settings/general#tasks, settings/preferences#tasks, settings/date-time#date-and-time, settings/email#capture]
order: 142
---

# Settings: How you work

<picture><source srcset="images/settings-notifications-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/settings-notifications-light.webp" alt="Settings, Notifications section with the options Enable notifications on this device and Include task titles."></picture>

The **Your day** and **Extras** groups of [Settings](settings.md) are about how the app behaves. Settings marked "this device" belong to the device you're on; the others follow your account.

## Today

Beside a sample Today:

- **Open on launch** (this device), including a [display](display-mode.md); see [Views](views.md#choose-where-the-app-opens). **Show the briefing** under Today's title.
- [Day parts](day-parts.md), the [Today limit](today-limit.md) and **Daily focus** ([Bento](method/rhythms.md#bento)).

## Tasks

- **Keyboard** (this device) · **Show shortcut hints**, **Single-key shortcuts** (turn off for voice input) and **Vim keybindings**. See [Keyboard shortcuts](keyboard.md#vim-keybindings). **Show details** still [expands a row](expand-a-row.md).
- **Click a task to** (Appearance → Task details): **Select, then edit the title**, **Open details** (opens, never edits) or the owner's default.
- **Priorities**: [your names](priorities.md) for each level.
- **Completing tasks**: [open subtasks](keep-open-subtasks.md).

## Features

The [feature switches](settings-features.md), then the settings of the [Focus](focus.md) timer, [daily notes](daily-notes.md) and [Resurface](notes-resurface.md), and [Maps](locations-and-places.md).

## Language and region

A page of **Account**, all following your account:

- **Language**: the language of the app. See [The app in your language](language.md).
- **Date and time**: how dates and times look and where weeks start (see below).
- **Calendar grid**: the Day and Week grid's hours, your day length, and whether meetings count toward it. See [Time blocking](time-blocking.md#adjust-the-grid).

### Date and time

Four choices that follow your account to every device:

- **Date format**: **System** (the way this browser writes dates), **Day-month** (`14/10/2026` or, with dots, `14.10.2026`), **Month-day** (`Oct 14`, `10/14/2026`) or **ISO** (`2026-10-14`). Month and weekday names are written in the [interface language](language.md).
- **Time format**: **System**, **12-hour** (`3:00 PM`) or **24-hour** (`15:00`).
- **Week starts on**: **System**, **Monday**, **Sunday** or **Saturday**. It decides where the Week view and the calendar of a date field start, and which days `this week` and `last week` cover in [filters](filters.md#periods).
- **My day starts at**: **Midnight** (the default) or a time up to 06:00. If you work past midnight, set it to when your day really ends: until then the app still treats it as the previous day. See [When a day ends](dates-and-times.md#when-a-day-ends).

The **Sample** shows which day is today, a due date, a date, a due time, a comment time and this week as they will appear. A change applies at once everywhere in the app, without a reload. With a numeric date order on **Automatic**, quick add reads dates like `3/11` in your date format too.

## Notifications

**Push notifications** for reminders on this device, and a test that shows whether they arrive. See [Notifications](notifications.md) and [Push notifications](push-notifications.md). **Delivery channels**: [ntfy, Pushover, Gotify or a webhook](notification-channels.md).

**Weekly digest**: an email on the day you choose with last week's numbers; it needs outgoing email from the server owner. See [the weekly digest](statistics.md#weekly-digest-by-email).

## Capture

- **Fastest on this device**: ways to add a task without opening OpenTodo first. [Android](android-app.md#quick-add-in-the-notifications), [iPhone](ios-app.md#siri-and-shortcuts) and a computer's browser each show their own, with a picture.
- **Quick add**: turn natural-language parsing on or off, and pick the languages it understands. Dates like `12/11` follow your date format. See [Quick add syntax](quick-add.md#languages).
- **Voice capture**: dictate tasks into quick add. Off until you turn it on, and the app explains first what your browser does with the audio. See [Quick add syntax](quick-add.md#voice).
- **Bookmarklet and extension**: the **Add to OpenTodo** bookmarklet, to save the page you're reading as a task. See [Capturing pages](capture.md).
- **Email to task**: your own secret address; an email sent there becomes an Inbox task, with the subject as its title, the text as its description and the attachment names listed, up to an hourly limit. Anyone who knows the address can add tasks, so keep it private: **New address** replaces it, and the old one stops working at once. See [Email to task](email.md).
