# A rhythm of one's own, and a pause

## Why

How often to hear from somebody comes only from their circles, so one friend in Family who wants a call every month needs a circle for one. "Not now" is always a week. The maintainer chose this on 2026-12-28 as one of six things worth taking from Monica.

## What Changes

- A person's page says how often to hear from them and changes it: as their circles, a rhythm of their own, or never.
- **Pause** takes a person out of who is due until tomorrow, for a week, for a month or until a date; the page says until when, and **Resume** ends it. It replaces **Not now**.
- The same in `/api/v1/people` (`every`, `quiet_until`), `ot people edit --every`, `ot people pause` and `resume`, and for AI apps `every_days` and `quiet_until`.
- The import from OpenTodo People stores somebody's own rhythm on them instead of making a circle for it.

## Impact

- Spec: `people`.
- One additive field on `person`: `every`.
