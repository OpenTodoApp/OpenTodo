## Context

`TitleField` parses the edited title with the quick-add parser against the viewer's logical today (`parseEdit`), and `editPlan` copies the parsed `due` into the patch. A time without a date resolves to today, or to the next day once past (`lineDue`, quick-add-past-time-tomorrow), so the task's own date is replaced.

## Decisions

**D1. The parser says when a due is a time alone.** `ParseResult.dueTimeOnly` is true when the due comes from a time with no date phrase, no time with its own date (`in 2 hours`), no recurrence and no deadline of today: exactly the case where `lineDue` invents the date. Day words that set today (`tonight`, a part of the day) count as a date phrase. Rejected: comparing the parsed date with today in the editor, which cannot tell `today 9am` from `9am` and breaks once the time rolls to tomorrow.

**D2. The task's date wins over the invented one, at commit.** `editPlan` marks such a plan `timeOnly`; `applyTitleEdit`, which every title editor commits through and which holds the stored task, writes `{date: <the task's date>, time}` with `dueOnTaskDay`. A task without a date keeps the parsed date, so the past-time rule still applies there. A zoned due keeps the date the viewer sees it on (`localDueOf`) and becomes floating, as any due typed in quick add is. Rejected: resolving only in `TitleField`, which would leave an editor that does not pass the due writing the wrong date.

**D3. The chip shows the kept date.** `TitleField` takes the stored `due` (optional) and maps the parse through `onTaskDay`, so the due chip reads Friday 09:00 before Enter. The same function makes the commit idempotent: the plan already carries the kept date.

**D4. Past time on a kept date.** The kept date is used as is, even when the time is already past on it: the date was set explicitly, and the past-time rule only fills in a date that was missing. A repeating task keeps its current occurrence's date; the rule is untouched because no recurrence was typed.

**D5. Routines.** Routine runs parse lines to create tasks (`rollPastTime: false`) and never go through `parseEdit`; `dueTimeOnly` is an extra result field they ignore.

## Data model, size, interface

No op, field or sync change: the write is the `due` field op through `mutate()`, offline first, converging per field. No dependency; bundle size unchanged within a few hundred bytes. No new chrome: the existing due chip shows a different date.
