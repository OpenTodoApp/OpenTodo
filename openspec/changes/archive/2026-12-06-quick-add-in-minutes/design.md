## Context

`inHoursAt` (`web/src/lib/nlp/dates.ts`, ported line for line in `internal/quickadd/dates.go`) reads `in`, a count and the hour unit, and adds the count to the hour of `now`. The minute words already exist in each vocabulary's `units.minute`, used by reminder offsets; `unitAt`, shared with the date and recurrence phrases, deliberately lists only hour, day, week and month.

## Decisions

### D1. One function for hours and minutes

`inHoursAt` becomes `inTimeAt`, which reads the hour unit through `unitAt` as before and otherwise the minute words, then adds `count × 60` or `count` minutes to `now` in minutes. A second `inMinutesAt` was rejected: it would repeat the `in` and count parsing for a one-line difference. Adding `minute` to `unitAt` was rejected: its other callers (`in N days`, recurrence intervals) would then accept minutes where no date can follow from them.

### D2. Minutes carry across midnight

The total is counted in minutes from midnight of the logical today, so the clock is `total / 60 mod 24 : total mod 60` and the date moves by `total / 1440` days. For hours this gives the same result as before.

### D3. "in a minute"

`countAt` already reads the one-words (`a`, `an`, `ein`, …), so `in a minute` means one minute from now, just as `in an hour` means one hour. It is kept for consistency: a title that only uses the phrase as an idiom is rare and the chip can be dismissed.

## Data model

None: `due` stays the floating `{date, time}`. No dependency, no size change.

## Interface budget

No new chrome: the existing due chip shows the resolved time.
