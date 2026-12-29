---
title: Issue import
summary: Bring the issues, cards and work items assigned to you in GitHub, GitLab, Jira, Linear, Trello and other trackers into OpenTodo as tasks that complete when they are done there.
audience: user
section: Integrations
specs: [webhooks, end-to-end-encryption, issue-connections]
screens: [settings/issues]
order: 35
---
# Issue import

Connect an issue tracker and the open issues assigned to you become tasks. They show up in Today, Next and your weekly review next to everything else, and they follow the issue: when it closes, the task is completed; when it reopens, the task reopens; when it is renamed, the task is renamed. Nothing is ever written back to the tracker.

It reads GitHub, GitLab, Gitea and Forgejo (Codeberg too), Jira (Cloud and Data Center), Linear, Trello, Redmine, OpenProject, Nextcloud Deck, Azure DevOps and ClickUp. "Issue" below means what each calls it: an issue, a card, a work package, a work item or a task.

The server owner turns issue import on under **Settings → Integrations → Issues**. Until then the panel says so and nothing is fetched.

## Connect an account

1. Create a token that can read your issues. The editor links to the right page for the service you pick:

   | Service | Host | Token |
   | --- | --- | --- |
   | GitHub | `https://github.com` or your GitHub Enterprise | Fine-grained token with **Issues: Read-only** (or a classic token with `repo` for private repositories) |
   | GitLab | `https://gitlab.com` or your own | Access token with the `read_api` scope |
   | Gitea / Forgejo | `https://codeberg.org` or your own | Access token with **read** on issues and user |
   | Jira | your site, such as `https://acme.atlassian.net` | Jira Cloud: your email and an [API token](https://id.atlassian.com/manage-profile/security/api-tokens) joined by a colon, `you@example.com:token`. Data Center: a personal access token |
   | Linear | none | Personal API key (Settings → Account → Security & access) |
   | Trello | none | Your API key and a token joined by a colon, `key:token` |
   | Redmine | your Redmine | API access key (My account), with the REST API enabled by the administrator |
   | OpenProject | your OpenProject | API token (My account → Access tokens) |
   | Nextcloud Deck | your Nextcloud | Your user name and an app password joined by a colon, `user:app-password` |
   | Azure DevOps | your organization, such as `https://dev.azure.com/acme` | Personal access token with **Work Items: Read** |
   | ClickUp | none | Personal API token (Settings → Apps) |

   Give the token an expiry date where the service offers one; you can replace it at any time.
2. Open **Settings → Integrations → Issues** and choose **Connect issues**.
3. Pick the service, enter its address where it asks for one, and paste the token. The token is stored on your server, outside the database and its backups, and is never shown again.
4. Choose which issues: all issues assigned to you, or only those in up to 20 places. On GitHub, GitLab and Gitea/Forgejo you can also take **all issues in these repositories**, and on Redmine **all issues in these projects**, whoever they are assigned to, for places where new issues have no assignee. Each service names them its own way: repositories as `owner/name` (GitHub, Gitea, Forgejo) or `group/project` (GitLab), project keys such as `WEB` (Jira), team keys such as `ENG` (Linear), board ids from the board's address (Trello) or board numbers (Deck), project identifiers (Redmine, OpenProject), project names (Azure DevOps) or list ids (ClickUp). You can also require up to 10 labels (tags in Azure DevOps and ClickUp; Redmine and OpenProject have none).
5. Choose the project the tasks go to (or the Inbox), whether issue labels become OpenTodo labels, and how often to check: every 15 minutes to once a day.

The connection checks the token at once and shows the account it belongs to. **Test token** checks it again later.

## What follows the issue

- A new open issue becomes a task with the issue's title, its text as notes and a link back to the issue. Issues that were already closed are not imported.
- What counts as done is the service's own: a closed issue; a Jira status in the Done category; a completed or canceled Linear issue; an archived Trello card or one whose due date is marked complete; a closed status in Redmine or OpenProject; a Deck card marked done or archived; the Closed, Done, Removed, Resolved or Completed state in Azure DevOps; a done or closed status in ClickUp.
- Closing the issue completes the task on the day it closed; reopening it reopens the task; renaming it renames the task.
- Your own edits win until the issue changes the same thing again. Complete a task yourself and it stays completed; rename it and it keeps your title until the issue is renamed.
- The notes are written once. Later edits to the issue text are not copied.
- Nothing is ever deleted. A task you moved to the Trash stays there. An issue that is unassigned from you, or loses a label you filter on, leaves its task as it is.
- With label mapping on, each issue label becomes the label of the same name, created when missing. Labels you add yourself are kept.

Tasks arrive on your devices with their next sync, like tasks from any other device, and work offline like every task. Pull requests and merge requests are never imported.

Linear, Trello and ClickUp are only reached at their own addresses (`api.linear.app`, `api.trello.com`, `api.clickup.com`); every other service only at the address you enter.

## The connection card

Each connection shows its state first: up to date and when, failed with the last error, or stopped with the reason. Then the host and account, the project, the filter and what the last run did. Use **Sync now** to check at once; checks and syncs are limited to 12 an hour.

A connection stops, and waits for you, when the provider refuses the token, when the host turns out to be on a private network the owner has not allowed, or when no token is stored. A restored backup never contains tokens, so after a restore enter each token again with **Edit → Replace token**. When the host is down, the wait between checks doubles, up to six hours.

## Limits

- Up to five connections per account, at most 1,000 new tasks per check; a larger backlog arrives over the next checks.
- Hosts on your local network work only when the owner allows private network targets (**Settings → Integrations → Webhooks**).
- Accounts with [end-to-end encryption](e2ee.md) cannot use issue import: the server would write issue text into the history unencrypted. Turning encryption on stops existing connections; their tasks stay.

Deleting a connection removes its token. The tasks it created stay as ordinary tasks.
