## Why

"… on 2.01.2027 remind me at 14:00" showed the chip "5 hours after": a reminder on a date-only due is kept as an offset from 09:00, and the chip and the task page printed that offset instead of the time the person typed. The chip's tooltip also opened over the line being typed.

## What Changes

- On a date-only due, the reminder chip reads "Remind at 14:00" (with the day when it is not the due day), and the task page names the reminder by its moment.
- The chips' tooltips open under the chip.
- What is stored and when it fires do not change: 09:00 on the due day plus the offset, so 14:00 on that day, and on the new day if the due moves.

## Capabilities

### Modified Capabilities

- `natural-language-capture`: a typed reminder time on a date-only due reads as that time.

## Impact

Web only (`ParseChips`, `RemindersField`, one new string in every catalogue). No op or server change.
