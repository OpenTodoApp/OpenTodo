# Proposal

## Why

Every check-in of every habit opens "How did it go?" under the row, in Today (and the Inbox), on the Habits screen and on the habit's page. Most check-ins have nothing to say: the line is one more thing to look at and to put away, and on a computer it stays until you focus it and press Escape. pixari asked (2026-12-31) that a habit asks only when you choose it for that habit, and that the question is easy to skip.

## What Changes

- **Ask per habit, off by default.** The habit form gets **Ask how it went after each check-in**. Only a habit with it ticked opens the line after a check-in (or after "Slipped" on an avoidance habit). Every existing habit starts without it, so after the update no habit asks until you tick it.
- **Easy to skip.** The line, and the touch screen's **Add a note**, carry a **×** (**Not now**) that puts it away with one tap or click; Escape and leaving the line still write nothing. The check-in is written at once either way.
- **Unchanged.** Notes already written, **Note** on a past day, the note marks and **Check-ins with a note**; logging through the API, CLI or MCP.

Not **BREAKING**: one additive op field on tasks, `habit_ask_note` (default false); no migration, route, setting, environment variable or dependency. An older client ignores the field and keeps asking after every check-in, as today.

Out of scope: asking on the native screens and widgets (they never open the line), the MCP and API tools setting the field (the form is where it is chosen).

Roadmap: none (a small evolution of habits from pixari's ask; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: "Check-in notes" opens the line only on a habit that asks, with a one-tap skip.

## Impact

- `internal/sync/ops.go` (new task field `habit_ask_note`), the generated op schema, the v1 surface and OpenAPI description.
- Web: `lib/habitActions.ts` (form input, `asksNote`), `app/habits/habitUndo.ts`, `CheckInNote.tsx`, `HabitForm.tsx`; text in every shipped language.
- Guide: docs/habits.md. Changelog fragment.
