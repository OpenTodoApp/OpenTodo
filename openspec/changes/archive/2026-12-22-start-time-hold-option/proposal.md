## Why

Holding a task due today back until its start time (#3195) changes Today for everyone who already uses start times. The maintainer asked whether that changes too much for existing users, so it becomes a choice, off by default.

## What Changes

- Today’s Display options gain **Wait for start times**, synced for the account (`user_prefs.start_time_hold`, additive), off by default.
- Off, a task due or with a deadline today stays in Today all day, as before 1.26; on, it waits for its start time. An overdue task shows either way.
