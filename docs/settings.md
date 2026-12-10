---
title: Settings
summary: A tour of Settings, what each section does, which choices belong to one device and which follow your account.
audience: user
section: Guides
specs: [web-app, settings-navigation]
screens: [settings]
order: 140
card: settings
---

# Settings

<picture><source srcset="images/settings-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/settings-light.webp" alt="Settings on a wide screen: the list of sections with the profile card and the search field on the left, the Account section open on the right."></picture>

Open **Settings** from the menu of your name at the bottom of the sidebar, or press <kbd>g</kbd> then <kbd>s</kbd>. On a wide screen `/settings` opens a home beside the navigation pane; on a phone each level is its own page with a back link.

Longer sections open as a short list of their pages, each with its state in a word, such as "Webhooks · 2". A row opens its page.

**Search settings** (<kbd>/</kbd>) and the command palette (<kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>K</kbd>) search every row: "passkey" lists **Settings › Account › Security › Passkeys**.

Every section and page has its own address, such as `/settings/integrations/webhooks`, to bookmark or share. Older links still work.

Each group of settings has a heading, one sentence and rows. Forms open from a button; removing something asks you to confirm first.

Some settings follow your account to every device; others belong to the device you're on, marked "this device", so your phone and laptop can differ. Each page's **Help** button opens its part of this guide beside it.

The owner and admins also see **People**; the owner alone sees **Server**. On the public demo, rows the demo refuses are disabled under a note naming them.

## You

Your account and how the app looks for you: [Settings: You](settings-you.md).

### Account

[Account](settings-you.md#account): **Profile**; **Security** with your password, two-factor authentication, passkeys, linked accounts, **End-to-end encryption**, your sessions and **Recent activity**; and **Invitations** waiting for you.

### Appearance

[Appearance](settings-you.md#appearance): **Theme and density** (System, Light or Dark, a theme, accent, density), **Layout** (the sidebar, which **More** destinations it shows, and **Task details** as a page or a side panel), all following your account.

### Workspaces

[Workspaces](workspaces.md): members, groups, invite links and [features](workspace-features.md).

## App

How the app behaves: [Settings: App](settings-app.md).

### General

[General](settings-app.md#general): **Start view and briefing**, **Keyboard**, **Focus timer**, **Priorities**, **Tasks**, **Notes** and **Maps**.

### Features

[Features](settings-features.md): the optional features, each with its switch and a link to its guide.

### Language and region

[Language and region](settings-app.md#language-and-region): the [language](language.md), [date and time](settings-app.md#date-and-time) (formats, first day of the week, when your day starts) and the calendar grid, on all your devices.

### Notifications

[Notifications](notifications.md): **Reminders** ([defaults](default-reminders.md)), **Push notifications** for reminders on this device with a test, **Delivery channels** such as ntfy, and the [weekly digest](statistics.md#weekly-digest-by-email).

### Capture

[Capture](settings-app.md#capture): quick add parsing and its languages, voice capture, the bookmarklet and extension, and email to task.

### About

[About](feedback-and-support.md#settings--about): version, docs, feedback and support.

## Connections

Connections to AI and other tools: [Settings: AI](settings-ai.md) and [Settings: Data](settings-data.md).

### AI

[AI](settings-ai.md): an overview of the three ways to use AI — the in-app **Assistant**, **AI apps** such as Claude or ChatGPT, and **Agent accounts** — then **Routines and memory**.

### Integrations

[Integrations](settings-data.md#integrations): **Calendars** (CalDAV apps, feeds and sync, as tabs), **Issues**, **Webhooks**, **Links to other apps** and **API tokens**.

## Data

[Data](settings-data.md#data): export and import, attachments, the sync status of this device, and archiving and restoring projects.

## Server

Owner and admins only; **Server** and the access policies inside **People** are for the owner alone. Every row: [Settings: Server](settings-server.md).

### People

[People](settings-server.md#people): **Users and invitations**, **Access policies** (two-factor, project invite links) and **Single sign-on**.

### Server

[Server](settings-server.md#server): one page each for backups, attachments, outgoing email, branding, maps, automations, speech to text and the audit log. Running the server: [Running with Docker](self-hosting/docker.md).
