# Design

## D1. The rule says it

A gap habit is a build habit whose rule is completion-relative (`every N days after completion`, or weeks, months). No new field: the rule already says "from the last time", tasks already repeat that way, and every device that reads the rule agrees. Avoidance habits keep calendar rules: their clean days follow the calendar.

## D2. Its days

Records are the truth. Sorting the done, tiny, partial and skipped records, each one's next date (the rule counted from it) is a day it was due; when the next record came later, that day is missed. The current occurrence is due too. Every other day from the first record to today rests (the target habits' rest day), which makes it editable with the existing day menu. Today is pending once the current occurrence is today or earlier; before that it rests and can still be kept. Strength uses the interval's calendar frequency (`Rule.Calendar` on the server; the device's `scheduled` already ignores the flag).

## D3. One check-in, one day

Completing a gap habit's current occurrence writes the record of today, not of the due date, and moves the series to the rule's days after today (`planCompletion`/`planSkip` on devices, `PlanActOn` on the server). Setting, clearing or logging any day up to today writes that day's record, then moves the series to the rule's days after the latest done, tiny or skipped day, or to today when none is left; taking back today's check-in is clearing today. The overdue check-in of calendar habits does not apply.

## D4. The form

**Every few days** is a fifth choice in How often, with a number of days (1–365) and quick picks 2, 3, 4, 7; it writes `every N days after completion`, and a habit with such a rule opens on it. The habit's facts read "Every 2 days after the last time".
