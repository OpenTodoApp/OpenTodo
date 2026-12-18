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

Chosen: **A** (2026-12-18, recorded in `docs/design-decisions.md`); the proposal file is deleted with the archive. It was recommended: It is the Date tool's own pattern (a row of quick choices that writes words), costs one tap, keeps the reminder visible as its own tool, and mirrors on native with no new native interface: a `reminder` tool in the engine's list whose options carry the new line. B adds a second picker to learn and a native picker to build; C hides the reminder behind the date and needs option sections in the bridge.

### D2. Writing the line
A pick appends `remind me <words>` and keeps the earlier reminders (a task can have several, as typed). A pick that matches a reminder already on the line does nothing, and its preset is marked. With no due on the line, only the moment is offered (an offset needs a due). The moment is always Tomorrow 09:00. The row closes after a pick and the caret goes to the end of the line (to its start when the line held nothing else).

The words come as the Date tool's do (`lineDue`): `web/src/lib/nlp/lineReminder.ts` words the reminder in the line's first language (its reminder word, then the due-time words, or a count, a unit and a before word: "erinnere mich 1 Stunde vorher", "przypomnij mi 15 minut wcześniej"), and keeps only a form the parser reads back as that reminder; a language without one (Latvian has no due-time words) falls to the next active language, and English is always active. A few case and plural forms of the unit after a count are named per language, by the count's plural category. The presets and their labels (`web/src/app/quickadd/reminderChoices.ts`) are shared by the web and the engine; the presets' row loads with its first open (`LineReminderPanel`), so the first load gains only the bell and its open state.

### D3. Native
The engine adds a `reminder` tool to `quickAddPreview().tools` after `date` (an additive `ShellQuickAddToolId` value), its options carrying `line` and `caret` like the date tool's; Custom… carries the line with the reminder word. Android's `QuickAddSheet.kt` and iOS's `QuickAddSheet.swift` already draw any tool from that list; they add a bell glyph for the tool and for the `reminder` chip (Android's `CHIP_GLYPHS` has no `reminder` entry and `Glyph` has no bell yet). No reminder semantics in Kotlin or Swift. For C, the bridge would need sections in a tool's options instead.

### D4. Older shells
A released shell refuses a tool whose required `id` it does not know, and at most four tools. The contract version goes to 2 (`mobile/contract/VERSION`), `ShellQuickAddPreview.tools` takes up to eight, and the engine adds the `reminder` tool only for a shell that reports contract version 2 or later (`REMINDER_TOOL_SINCE` in `quickAddView.ts`, read from the channel state). Older shells keep their four tools.
