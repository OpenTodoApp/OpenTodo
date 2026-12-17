# Design: time ranges in quick add

## D1. One time phrase with a length

`matchTimeAt` (both parsers) also tries a range at the same place a clock time is read, after an optional "at" word. Up to five tokens are joined without their spaces and read as `H[:MM][am|pm]` dash `H[:MM][am|pm]`; a token joins only next to the dash or as an `am`/`pm` word, so a number before a range never glues onto it (`Call 1 3-4pm`). The longest phrase wins, so `3pm - 4pm` beats `3pm` alone. The match carries the range's length in minutes; after the line is read, the parser makes it the estimate when no estimate token set one, with the time's span, so the due and estimate chips cover the same words (like the spent chip shares the estimate's span). A dismissal of either chip therefore keeps the whole range as text.

Bare hours (`15-16`) follow the rule that a bare number is not a time: they count after an "at" word, or when the end hour is 13 or later, which only a 24-hour clock writes. `3-4` stays a quantity (dash-ranges). Dates still win a tie, so in day-first order a dashed pair that is a valid date (`10-12`) stays a date.

`am`/`pm` on the end applies to a start without one when that keeps the start before the end; the start's `am`/`pm` applies to an end without one the same way (`3pm-4:30` is 15:00–16:30). A range whose end is not after its start is no range.

## Data model

None: the result is the existing due time and `estimate_minutes`. Offline and convergence are unchanged, since the parse runs on the device and writes the task as one create op like any quick-add line. No dependency; no effect on image size or memory.

## Interface

No new chip kind or control; the existing due and estimate chips show. Within the interface budget: nothing added to chrome, properties or shortcuts.
