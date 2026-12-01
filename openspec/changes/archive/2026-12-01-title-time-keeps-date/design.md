## Context

`TitleField` parses the edited title with the quick-add parser against the viewer's logical today (`parseEdit`), and `editPlan` copies the parsed `due` into the patch. A time without a date resolves to today, or to the next day once past (`lineDue`, quick-add-past-time-tomorrow), so the task's own date is replaced.

## Decisions

**D1. The parser says when a due is a time alone.** `ParseResult.dueTimeOnly` is true when the due comes from a time with no date phrase, no time with its own date (`in 2 hours`), no recurrence and no deadline of today: exactly the case where `lineDue` invents the date. Day words that set today (`tonight`, a part of the day) count as a date phrase. The parser's dates are unchanged: quick add, routines (`rollPastTime: false`) and the server parse exactly as before, and `dueTimeOnly` is an extra field only the title edit reads. Rejected: comparing the parsed date with today in the editor, which cannot tell `today 9am` from `9am` and breaks once the time rolls to tomorrow.

**D2. The task's date wins over the invented one, at commit.** `editPlan` marks such a plan `timeOnly`; `applyTitleEdit`, which every title editor commits through and which holds the stored task, writes the due with `dueOnTaskDay`. The date is taken as the viewer sees it (`localDueOf`) and written back with `dueFromView`, as the date field does, so a zoned due keeps its zone. Rejected: resolving only in `TitleField`, which would leave an editor that does not pass the due writing the wrong date; dropping the zone, which silently changes what the task means.

**D3. The chip shows the kept date.** `TitleField` takes the stored `due` (optional) and maps the parse through `onTaskDay` with the parse's logical today, so the due chip reads Friday 09:00 before Enter. The plan then already carries that date, so the commit is idempotent.

**D4. Only a later date is kept.** The task's date is kept only when it is after the logical today (`logicalDay` with the day start). A task due today, overdue or without a date gets the quick-add day the parser gave: the logical today, or the first later day on which the time is still ahead. Rejected: always keeping the date, which saved a passed time on a today task as overdue at once, and with a 04:00 day start at 00:30 saved `at 2am` on the logical today, 22 hours in the past. A repeating task keeps its current occurrence's date when it is later; the rule is untouched because no recurrence was typed.

**D5. A deadline typed in the same edit.** The task's date is kept only when it is also not after a deadline typed in the edit; otherwise the quick-add day applies. A task due Monday 19 October edited with ` 9am deadline friday` (16 October) gets the quick-add day; one due Wednesday 14 October keeps it at 09:00. The rule lives in the title-edit path only (`dueOnTaskDay`, `onTaskDay`). Rejected: capping the parser's due at the line's deadline, which pulled quick-add dues and repeat starts back onto deadlines already past, in quick add, routines, the server and the CLI. A deadline already stored on the task is not consulted.

## Data model, size, interface

No op, field or sync change: the write is the `due` field op through `mutate()`, offline first, converging per field. No dependency; bundle size unchanged within a few hundred bytes. No new chrome: the existing due chip shows a different date.
