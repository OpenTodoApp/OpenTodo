---
title: People
summary: "The people in your life beside your tasks: what is open with each, how to reach them, a diary of your moments together, who is in a meeting, and import from an address book or a file."
audience: user
section: Reference
specs: [people]
screens: [people, features/people]
order: 53
---

# People

Keep the people in your life beside your tasks, and see on one page what is open with each of them. Nobody you add needs an account, and OpenTodo never contacts them.

## Turn People on or off

**Settings → Features → People** turns People on or off for your account on every device. It is off by default. Off hides the People space and saved people everywhere without deleting anybody.

## Add someone

Open **People** from the sidebar's space switch and choose **New person**. A name is enough; a nickname, ways to reach them, a line about them and what to remember can follow. **Pin** in the ⋯ menu puts someone at the top of People and in the sidebar.

## What is open with someone

A person's page lists your open tasks with them, from every workspace:

- **Waiting on**: tasks you wait on them for, the longest wait first.
- **To talk about**: what to bring up when you next speak.
- **To do**: everything else that is about them.

**+** beside a group adds a task there; it also goes to your Inbox. Completing it on the page completes it everywhere.

## The diary

Keep a call, a message or time together with one or several people, on the day it happened, in a few words and with a place if you like. **Keep a moment** is in the **Diary**, under **All people** in the sidebar and beside **People** on a phone, and in **Story** on a person's page, where that person is already chosen.

- **Diary** lists every moment by month, the newest day first. A name opens that person's page. What happened on this day in earlier years stands on top.
- **Story** on a person's page lists the moments with them, so you can look at the last one before you call.

Choose a moment's words to change or delete it; Undo brings it back. Deleting a person leaves the moments with them in the diary. Nothing reminds you to call anybody, and nothing is counted.

## Link a task

- In a task, choose the person under **Assignee → Not in the app**: the task waits on them.
- In a task's menu, **Person…** puts it under **To do** on their page; choosing them again takes it off.
- On their page, a task's menu moves it to another group or removes it from them.

A task that already waits on a typed name appears on the page of the one person with that name or nickname. When two people share it, it appears on neither until you choose one.

## In your calendar

With your calendars in OpenTodo ([calendar sync](calendar-sync.md) or a [subscribed calendar](calendar-feeds.md)), open an event to see the saved people in it, each with the open tasks between you. Their page lists the next meetings with them under **Details**.

- **An event with guests** shows a person whose email address, or else name or nickname, is among them.
- **An event without guests** shows a person whose name or nickname is in the title, written the same way: "Lunch with Marco".
- When two people fit, neither is shown.

After you turn People on, a calendar brings its guests with its next refresh, for a subscribed one within the hour or with **Refresh now**.

## Import contacts

⋯ → **Import contacts** shows who is in a file or an address book. Nobody is chosen at the start, and only the people you choose are saved. Someone already in People is marked. One Undo takes the whole import back. Photos and birthdays are not imported.

**From an address book**, when the server's owner has [calendar sync](calendar-sync.md) on: iCloud, Fastmail, Nextcloud or any other CardDAV server, up to 5,000 contacts.

- **The name of a calendar account** you have connected uses its app password, which must allow contacts too (Fastmail asks when you create one).
- **Other address book…** asks for the server, your username and an app password. For iCloud: `contacts.icloud.com`, your Apple Account's email address, and an app-specific password from account.apple.com.

Your server fetches the contacts for your device and keeps neither them nor the password. It never changes your address book, and later changes there do not reach People; import again to add who is new.

**From a file**: a vCard file (`.vcf`) of up to 50 MB and 5,000 contacts. It is read on your device, and the people you leave out never reach your server.

- **iCloud**: on icloud.com open Contacts, select the contacts, then Export vCard.
- **Google**: on contacts.google.com choose Export, then vCard. Google and Outlook contacts come in as a file only.

## Who can see them

People and the moments with them are yours alone: they sync to your devices and never to other members, not even for a task in a shared project. With [end-to-end encryption](e2ee.md) on, names, contact details, notes and what you write about a moment are encrypted; the days and which people were there are not. AI apps see them only when you say so, below. The guests of your calendar's events are kept on your server with the events, as readable as their titles, only while People is on, and shown to you alone, not to people you [share a calendar](shared-calendars.md) with. Your [export](import-export.md) holds your people and moments, and importing it brings them back.

## Let AI apps see them

AI apps you connect see nobody until you turn on **Settings → AI → AI apps → Let AI apps see my people**. An app may then read your people, the tasks open with each and the moments with them, and with a token that can make changes also add and change people, link tasks to them and keep a moment. An app that lists your calendar's events is told which saved people are in them, never who else is. **Hide from AI apps** in a person's ⋯ menu keeps that person, and every moment they were in, out of every answer about people; a task that waits on them still shows the name, as it does for one you type. The [in-app assistant](assistant.md) and [agent accounts](mcp.md#agent-accounts) never see them, and with end-to-end encryption neither does an app. The tools are in [AI assistants (MCP)](mcp.md#people).

## From the terminal and the API

[`ot people`](cli.md#people) lists, adds and changes people, links tasks to them, keeps and lists moments and brings in contacts from an address book; the [HTTP API](api.md#people) does the same with a full-access token.
