# Design

## D1. Shown once a notification has reached the device

The bell renders only when the local notification cache (`db.notifications`, the list the bell already reads) is non-empty. Read or unread does not matter: once something has reached the person, the bell is where they find it again, and it must not come and go with Mark all as read.

Alternatives considered:
- **A setting "Notifications in the app"**: one more switch in an already long Settings, for a control that can decide by itself. Rejected.
- **Show it only with shared projects, workspaces or routines**: needs several reads (memberships, routines, task pages, invitations) and misses a guest's reply on a task page or a workspace invitation that arrives before any of them. The cache is the one thing every kind goes through. Rejected.

While the cache is being read the bell is not drawn; the read is the same local IndexedDB query the bell made before, so the footer settles in the first frames of the shell.
