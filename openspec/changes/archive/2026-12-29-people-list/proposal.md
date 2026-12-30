# The list of people says whom to hear from

## Why

The list shows a name and what is open. Whom the user has not heard from in a while is on another view, and saying "we spoke" takes three taps: the person, Details, the button. A contact of yesterday needs the history. The maintainer chose this as the first phase of the plan for People on 2026-12-29.

## What Changes

- A person's row says under the name when the user was last in touch and their circle; the time takes the warning colour once their rhythm has passed.
- The list can be ordered by name, by longest silence or by next date, and the device remembers it.
- From a row the user says they were in touch today, yesterday or another day, and pauses: a swipe on a phone, a check on the row and its menu on a computer.
- The person's page offers yesterday and another day beside **In touch today**.

## Impact

- Spec: `people`.
- Web app only. No new field, route or dependency; writes go through `heardFrom`, `saveLine` and `pausePerson`.
