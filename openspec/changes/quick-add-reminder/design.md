# Design

## Context

Reminder words are parsed today (`web/src/lib/nlp/reminders.ts`): an offset from the due ("30 min before", "at due time") or a moment ("tomorrow at 9"), resolved against the final due when the task is created. Quick add's tools only start tokens (`#`, `@`, `p`, `+`, `~`) or, for the date, open a picker that writes words into the line (`LineDatePicker`, `withDue`). The native sheets draw what the engine's `quick-add` view gives them (`web/src/app/surfaces/quickAddView.ts`): a list of tools, each with options that carry the new line or the text to insert.

## Decisions

### D1. The proposal stories
`web/src/proposals/quick-add-reminder.stories.tsx`, under **Proposals/quick-add-reminder**, each showing the phone's sheet and a list's quick add line with the tool open on `Call the plumber tomorrow 17:00`:

| Story | What it is |
| --- | --- |
| A: Bell with presets | A bell tool after the date. It opens one row of presets, one tap each: At due time, 15 min before, 1 hour before, 1 day before, and a moment (Tomorrow 09:00, or Today 18:00 when the line has no due). Custom… starts `remind me ` at the end of the line, so any phrase can be typed. |
| B: Bell with a picker | A bell tool that opens a small picker: the four offsets before the due, then a day row and a time row with a time field for an exact moment. |
| C: Remind me in the Date tool | No new tool. The Date tool's picker gains a Remind me row (None and the four offsets) under the times. |

Recommended: **A**. It is the Date tool's own pattern (a row of quick choices that writes words), costs one tap, keeps the reminder visible as its own tool, and mirrors on native with no new native interface: a `reminder` tool in the engine's list whose options carry the new line. B adds a second picker to learn and a native picker to build; C hides the reminder behind the date and needs option sections in the bridge.

### D2. Writing the line
A pick appends `remind me <words>` and keeps the earlier reminders (a task can have several, as typed). A pick that matches a reminder already on the line does nothing. With no due on the line, only the moments are offered (an offset needs a due).

### D3. Native
The engine adds a `reminder` tool to `quickAddPreview().tools` after `date` (an additive `ShellQuickAddToolId` value), its options carrying `line` and `caret` like the date tool's. Android's `QuickAddSheet.kt` and iOS's `QuickAddSheet.swift` already draw any tool from that list; they add a bell glyph for the tool and for the `reminder` chip (Android's `CHIP_GLYPHS` has no `reminder` entry and `Glyph` has no bell yet). No reminder semantics in Kotlin or Swift. For C, the bridge would need sections in a tool's options instead.
