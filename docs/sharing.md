---
title: Sharing and comments
summary: Share a project with people on your server, choose what they can do, assign tasks, and talk it through in comments with @mentions.
audience: user
section: Guides
specs: [project-sharing, invitations]
screens: [share-dialog#share-a-project]
order: 70
card: comments
---
# Sharing and comments

<picture><source srcset="images/share-dialog-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/share-dialog-light.webp" alt="The Share dialog for Home renovation: an email field, a role menu set to editor, and the member list with the owner and one editor."></picture>

Share a project with people on your OpenTodo server, such as your partner or a [workspace](workspaces.md) team. Everyone sees the same tasks, edits sync within seconds, and each task has a comment thread.

## Share a project

1. Open the project and select **Share** at the top (or <kbd>Shift</kbd>+<kbd>S</kbd>).
2. Type the person's email address.
3. Pick a role and select **Share**.

It reaches their devices at their next sync, with its tasks; new contacts [accept first](roles-and-assignments.md#when-someone-is-asked-first). Shared projects show a people icon in the sidebar (with a mouse, on hover).

### Sub-projects

**Include sub-projects**, on by default, gives the same role on every sub-project you may share; an invitation keeps it. Higher roles stay, private sub-projects stay private, and one added later stays private until shared.

Email works only for people with an account on your server; anyone else gets [an invite link](#invite-with-a-link).

## Invite with a link

An invite link adds one person to the project, with or without an account. In **Share**, select **Create a link…**, pick a role, optionally an email and an expiry, then copy it and send it yourself. It is shown once and works once; the dialog lists and revokes waiting links. See [Invite people](invite-people.md#invite-with-a-link).

### Who can bring new people

Whether a link can create an account depends on who made it and the server's settings. See [Who can bring new people](invite-people.md#who-can-bring-new-people).

## Share with a public link

A public link shows a project's open tasks to anyone with it, view-only or with ticking; a **Public** badge marks the project. See [Public links](public-links.md), or [task pages](task-pages.md) for one task.

## Choose a role

Viewers see the project and comment, editors also change tasks, the note and the [routines](routines.md#routines-of-a-shared-project), admins also manage the project and its members, and the one owner can also delete or hand it over. Change roles next to a name in **Share**; **Remove** takes someone out, with **Also remove from sub-projects** of those too. See [Roles and assignments](roles-and-assignments.md#choose-a-role).

## Invite someone new

Sign-up is closed by default: send an invite link, or ask the server's owner or an admin for a server invitation. See [Invite people](invite-people.md#invite-someone-new).

## Leave or hand over a project

**Leave** next to your name in **Share** takes the project off your devices; everyone else keeps it. The owner hands it over with **Make owner** first. See [Roles and assignments](roles-and-assignments.md#leave-or-hand-over-a-project).

## Assign tasks

In a shared project, a task is assigned to one member under **Assignee** or with <kbd>Shift</kbd>+<kbd>A</kbd>; **Assigned to me** (<kbd>g</kbd> <kbd>a</kbd>) lists everything assigned to you. See [Roles and assignments](roles-and-assignments.md#assign-tasks).

## Comment on a task

Every task has a comment thread under **Comments**, with @mentions, replies and simple formatting; everyone who can see the task can comment, offline too. See [Comments and activity](comments-and-activity.md#comment-on-a-task).

## See what others changed

**Updates** (<kbd>g</kbd> <kbd>h</kbd>) lists the latest changes in all your shared projects; **Activity** inside a project shows its changes only. See [Comments and activity](comments-and-activity.md#see-what-others-changed).

## Things to know

- **Working alone?** [Hide sharing](workspace-features.md#hide-sharing).
- **Labels and reminders stay personal.** Only you see the labels and reminders you add to a shared task.
- **Moving a task out of a shared project** to your own project or Inbox makes a copy there and removes the original for everyone.
- **Only the owner deletes a shared project.** It disappears for every member; its open tasks go to the owner's Inbox.
- **End-to-end encryption and sharing don't mix.** Shared projects are never encrypted, and an account with [encryption](e2ee.md) on can't share new projects.
