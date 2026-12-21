# A refused write says why

## Why

GitHub issue #3043: a Fastmail account connected with a read-only app password read the calendar fine, then every check failed with `Failed · Error: http_405`. Fastmail answers a write with a read-only password with `405 Method Not Allowed`; other servers answer `403`, which was shown as a refused password. Neither tells the person that the password needs write access, nor offers the fix.

## What Changes

- A `403` or `405` answer to writing or deleting a task's event stops the connection with the new reason `write_refused` in the state `reconnect`, instead of `http_405` retried with backoff or `unauthorized`.
- The card says: "The calendar refused to save a task: this password can only read. Give it write access to calendars, then Reconnect", with **Reconnect**. A new password resumes it, as does choosing another calendar to write into.
- The guide's Fastmail step says the app password needs read and write access to calendars.

No new op field, route or environment variable.

## Out of scope

- Showing a failing connection outside Settings (issue #3044).
- Microsoft connections, which already stop with `calendar_read_only` on a refused write.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `calendar-sync`: a refused write stops the connection in `reconnect` with `write_refused`.
