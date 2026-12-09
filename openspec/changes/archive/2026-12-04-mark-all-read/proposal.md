# Mark all notifications as read

## Why

Assigning many tasks to a new member gives them one bell entry per task, and each could only be cleared by opening its task (GitHub issue #2470).

## What Changes

- The bell's list offers **Mark all as read** while any notice other than an unanswered invitation is unread. It marks them read on the device at once, works offline, and confirms each one with the server through the existing read route, as opening a task does.
- Membership invitations stay unread until they are answered, because their Accept and Decline show only while unread.

Not **BREAKING**: no new route, field or setting.

Out of scope: a server route that marks all at once, and deleting notifications.

ROADMAP: not on the roadmap; GitHub issue #2470.

## Capabilities

### Modified Capabilities

- `app-shell`: ADDED "Mark all notifications as read".
