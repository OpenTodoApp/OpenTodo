# A reminder before a birthday

## Why

Today names somebody on their birthday, too late for a gift. The maintainer chose a notice before a birthday, off at the start, on 2026-12-28 as one of six things worth taking from Monica.

## What Changes

- Each date on a person's page has a reminder, off until chosen: on the day, a day, a week or two weeks before.
- The reminder is a task that repeats every year on the day, with a link to the person. It follows the date and goes when the date, or the person, does.
- The same in the API, `ot people remind` and for AI apps.

## Impact

- Spec: `people`. A `person_link` gets one more role, `day`, which older apps ignore and keep. No new field, no new kind of notification.
