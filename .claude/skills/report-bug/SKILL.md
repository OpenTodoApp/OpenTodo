---
name: report-bug
description: Use when asked to report, file, raise or post a bug, crash, regression or broken behaviour in OpenTodo on GitHub, or to add details to an existing OpenTodo bug report.
---

# Reporting a bug

A report a maintainer can reproduce, in the shape of `.github/ISSUE_TEMPLATE/bug_report.yml`, on `OpenTodoApp/OpenTodo`, never a duplicate.

## 1. Route it

- **A security problem** (data of another account, auth bypass, injection): no public issue. Point the person to private reporting in `SECURITY.md`, then stop.
- **A question or setup help:** Discussions (`.github/ISSUE_TEMPLATE/config.yml`), not an issue.
- **Anything else:** continue.

## 2. Search, then verify what you found

Pass `-R OpenTodoApp/OpenTodo` to every `gh` command, even inside the clone: without it `gh` can search another repository.

```sh
gh issue list -R OpenTodoApp/OpenTodo --state all --search "<two or three key words>" --limit 20
```

Search two or three wordings. Open every candidate before you mention it:

```sh
gh issue view <n> -R OpenTodoApp/OpenTodo --json number,title,state,stateReason,body,comments
```

Its state and its **last** comment decide what it is: open, closed as fixed (which release?), closed as a duplicate (of what?). Early comments are history.

- **Open and the same bug:** comment on it with only what it lacks (device, version, a new path to the bug). Nothing new to add: post nothing and tell the person to react with 👍.
- **Closed as fixed** in a release newer than theirs: tell them to update. Same or older: a new issue that links it.
- **No match:** a new issue.

## 3. Get the required fields from the person

The template requires **OpenTodo version** and **How do you run it?** (Docker, Docker Compose, Coolify, Binary, Other). Ask for any you don't have before drafting; never post "not provided". Also ask for the device and browser (or the iOS or Android app) when the bug is on a phone.

## 4. Draft with the template's headings, in order

```markdown
### What happened?
What they did, what they expected, what happened instead.

### Steps to reproduce
1. Open …
2. Tap …
3. See …

### OpenTodo version
v1.16.0 (server); iOS app 1.10.3 when it's the app

### How do you run it?
Docker

### Device and browser
iPhone 18, OpenTodo iOS app, light mode

### Logs or console output
Only lines about this bug.
```

- Only what the person told you. A cause you found in the code goes in a separate **Notes** heading at the end, named as your reading.
- Remove passwords, tokens, session ids, emails, IP addresses and recovery codes, and lines unrelated to the bug.
- A title that says what is broken and where: `Today on iOS: white status icons on the light page`.
- Link only issues you opened in step 2.

## 5. Show it, then post

Show the person the exact title and body (or comment) and wait for their OK. If they already said to post without seeing it, post, then show them the posted text with the link. Either way:

```sh
gh issue create -R OpenTodoApp/OpenTodo --title "<title>" --body-file <file>
gh issue comment <n> -R OpenTodoApp/OpenTodo --body-file <file>
```

No `--label`: triage labels issues. Give the person the link. A screenshot can't be attached through `gh`; tell them to edit it in on GitHub.

If they want to fix it themselves, say so in the issue ("I'd like to work on this") so nobody else takes it (`docs/contributing/first-contribution.md`).
