---
title: People
summary: "The people in your life beside your tasks: what you are waiting on, what to talk about and what to do for each, how to reach them, and import from a contacts file."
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

## Link a task

- In a task, choose the person under **Assignee → Not in the app**: the task waits on them.
- In a task's menu, **Person…** puts it under **To do** on their page; choosing them again takes it off.
- On their page, a task's menu moves it to another group or removes it from them.

A task that already waits on a typed name appears on the page of the one person with that name or nickname. When two people share it, it appears on neither until you choose one.

## Import contacts

⋯ → **Import contacts** reads a vCard file (`.vcf`) of up to 50 MB and 5,000 contacts. The file is read on your device: only the people you choose are saved, and the rest never reach your server. Someone already in People is marked. One Undo takes the whole import back.

- **iCloud**: on icloud.com open Contacts, select the contacts, then Export vCard.
- **Google**: on contacts.google.com choose Export, then vCard.

Photos and birthdays are not imported.

## Who can see them

People are yours alone: they sync to your devices and never to other members, not even for a task in a shared project. With [end-to-end encryption](e2ee.md) on, names, contact details and notes are encrypted. AI apps see them only when you say so, below. Your [export](import-export.md) holds them, and importing it brings them back.

## Let AI apps see them

AI apps you connect see nobody until you turn on **Settings → AI → AI apps → Let AI apps see my people**. An app may then read your people and the tasks open with each, and with a token that can make changes also add and change people and link tasks to them. **Hide from AI apps** in a person's ⋯ menu keeps that person out of every answer about people; a task that waits on them still shows the name, as it does for one you type. The [in-app assistant](assistant.md) and [agent accounts](mcp.md#agent-accounts) never see them, and with end-to-end encryption neither does an app. The tools are in [AI assistants (MCP)](mcp.md#people).

## From the terminal and the API

[`ot people`](cli.md#people) lists, adds and changes people and links tasks to them; the [HTTP API](api.md#people) does the same with a full-access token.
