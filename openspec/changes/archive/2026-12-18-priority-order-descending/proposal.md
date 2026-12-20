# Priority order starts with priority 1 first

## Why

GitHub issue #3172: a person who switches a list between Manual order and Priority has to open More options and switch the direction to Descending every time, because Priority starts ascending (priority 4 first). Lowest priority first is rarely wanted.

## What Changes

- Choosing **Priority** in Order by, from the Display options panel or with `r o p`, sets the direction to descending (priority 1 first), as choosing Urgency already sets its own starting direction.
- The person can still reverse it under More options or with `r r`; that stored direction stays. Choosing Priority while it is already the order writes nothing.
- Applies wherever the panel offers Order by: project, label and Inbox pages, Today and Upcoming, saved views and the New view page.

No new op field, no route, no environment variable. The direction is the existing `sort_dir`, written through the same ops. The API default (`sort_dir` `asc`) is unchanged.

## Out of scope

- Rewriting directions already stored with Priority.
- Starting directions for other orders.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `list-display-options`: Priority starts with priority 1 first.
