## Decisions

### D1. Grammar: `every N months on the <ordinal> weekday`
The interval comes first, like `every 2 weeks on saturday`, and the pattern after `on` is the existing monthly one. "the" is optional on input and stored, because "every 6 months on last weekday" reads wrong. Rejected: `every last weekday every 6 months` (two "every"s) and RRULE-like words (`every 6th month`), which are harder to type and to read.

### D2. The months follow the due date
The rule repeats in every Nth month counted from the month of the current due date, the dates of `FREQ=MONTHLY;INTERVAL=N` with `DTSTART` on the due date, which is how CalDAV serves it. A due date before the rule's day in its month is followed by the rule's day in that same month. Catching up keeps the phase. Without a due date, the first occurrence is the nearest matching day, which then sets the months. Rejected: counting from January (fixed half-years), which differs from every calendar app's reading of the RRULE.

### D3. RRULE both ways
`INTERVAL` is served for these rules and read back; before, an RRULE with `INTERVAL` and `BYDAY` on `FREQ=MONTHLY` was refused.

### D4. No new control
The Repeat dialog already takes any typed rule with a preview. Pickers for ordinals and weekdays are a separate design question (#2664 point 2).

## Size and data
No new op field: the rule is the existing `recurrence` string. Two new messages, translated. No dependency.
