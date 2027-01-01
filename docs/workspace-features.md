---
title: Workspace features
summary: The core OpenTodo always has, and Notes, Habits, Time tracking, Focus, Routines, Reviews, Locations and Sharing on or off for everyone in a workspace, without losing any data.
audience: user
section: Guides
specs: [workspaces, first-run]
screens: [features/sharing#hide-sharing]
order: 72
---
# Workspace features

<picture><source srcset="images/workspace-features-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/workspace-features-light.webp" alt="Settings, Workspaces, Family, the Features tab: Notes, Calendar, Habits, Focus, Routines, Reviews and Locations switched on, Time tracking off."></picture>

A family workspace may not need time tracking, and a team may not want habits. Each workspace, your default one too, can show only the features its people use.

## The core

OpenTodo is a to-do list first. The Inbox, Today, Upcoming, Anytime, the Calendar, Views, tasks with reminders and repeats, projects, labels, search, sharing, comments, Completed, Trash and sync are always there. The core is what we keep stable: a release never removes or renames something in it, and a bug in it comes before any new feature.

A new account starts with the core only. Turn on the rest in the setup on your first visit, from the blocks button beside the bell at the bottom of the sidebar, in [Settings → Features](settings-features.md), from **Add features** under **More**, or by searching for the feature's name. [What else it can do](what-else.md) has one example for each. The blocks button counts the workspace's features you can turn on and your own that start off, such as People and Goals; a feature a new version adds comes first in its sheet, under **New**. **Hide this button** puts it away, and it comes back only once for each feature a later version adds. A workspace from before that, or a new shared one, starts with everything on.

## Switch a feature

Open **Settings → Workspaces**, pick the workspace and choose the **Features** tab. It has one switch per feature:

- **Notes**, with daily notes
- **Calendar**, with time blocks
- **Habits**
- **Time tracking**, with the planned and tracked totals on Today
- **Focus**
- **Routines**
- **Reviews**: Close the day, the weekly review, Statistics and Objectives
- **Locations**, with maps
- **Sharing**: Share, Assign, Assigned to me and publishing pages. It is part of the core and on for everyone; turn it off if you work alone

The owner and admins change the switches for everyone in the workspace, and it needs a connection to your server. Other members see the switches but cannot change them; their devices follow at the next sync.

## What off means

While that workspace is open, a feature that is off leaves the sidebar, search and the task menus, and its keys do nothing. Switch to another workspace and it is back.

Nothing is deleted. Tasks keep their locations and time entries, habits keep their days, and turning the feature on again shows everything as it was. A link to the feature's page says it is off, with **Turn on** for the owner and admins. Off never stops anything: a running timer keeps its **Stop**, and a running Focus session can be stopped from that page. The feature's Settings sections stay.

Your own switches still apply on top: with Habits on in the workspace, you see habits only if **Habits** is on in [How you work](settings-you.md#how-you-work). While a workspace has a feature off, its row there is hidden.

The [API](api.md#workspaces), the [command line](cli.md), [MCP](mcp.md), the export and [CalDAV](caldav.md) work on every feature's data whatever the switches say.

## Hide sharing

If you work alone, turn **Sharing** off. **Share**, **Assign**, **Assigned to me** and publishing pages leave the app for that workspace.

Nothing stops being [shared](sharing.md). A project with other people, a public link or a waiting invite link keeps **Share**, an assigned task keeps its assignee, and a published page keeps its settings, so you can always see and end it.
