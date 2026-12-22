## Why

Quick add takes a recognised date out of the title: "22 December Fix the car" becomes "Fix the car", due 22 December. Some people name their tasks with the date in them and want both (GitHub issue #3432).

## What Changes

- A new device setting in Settings → Capture → Quick add, "Keep dates in the title", off by default, shown while parsing is on.
- With it on, the words of a recognised due date stay in the title and the task still gets the date. Every other attribute (priority, project, labels, repeat, estimate) still leaves the title.
- It applies wherever a typed line is read with quick-add syntax on this device: quick add, the native quick add, Search's Add as a task, Make tasks from notes, Android's notification reply and typed subtasks.

## Capabilities

### Modified Capabilities
- `natural-language-capture`: a per-device setting keeps the due date's words in the title.

## Impact

`web/src/lib/nlp/settings.ts` (a `keepDates` flag in the device's quick-add settings), `web/src/lib/nlp/parse.ts` (`keepDates` in the parse context), the callers that build the context, `QuickAddSettings.tsx`. No op, no sync: the setting is stored on the device like the others of the section.

Out of scope: keeping other attributes in the title. Advances no ROADMAP.md item.
