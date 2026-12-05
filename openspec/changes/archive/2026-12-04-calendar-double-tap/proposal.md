# A second tap opens a calendar task

## Why

In Day, Week and Month a task opens on a double-click, which a touch screen never sends: a first and second tap both only selected the task, so it could not be opened from the calendar's grid on a phone or tablet (GitHub issue #2098). The phone's calendar lists already open on a tap (phone-calendar).

## What Changes

- On a touch screen, a second tap on the same calendar task within 350 ms opens it, as a double-click does; the first tap still selects it. Day and Week blocks, the lane and overflow rows, Week's agenda and Month's rows. Mouse and pen clicks are unchanged.

Not **BREAKING**.

ROADMAP: not on the roadmap; GitHub issue #2098.

## Capabilities

### Modified Capabilities

- `time-blocking`: ADDED "A second tap opens a calendar task".
