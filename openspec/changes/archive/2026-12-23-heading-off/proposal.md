# Proposal

## Why

A user on Discord tapped Heading 1 by mistake in a task's notes on a phone, tapped it again expecting it to come off, and was stuck: the second tap does nothing, and neither the formatting row's More menu nor the `/` menu has a way back to normal text. Only `Ctrl+Alt+0` on a keyboard does it, or deleting the line.

## What Changes

- **Heading 1, 2 and 3 toggle**: run on a line that already is a heading of that level, the command makes it normal text. On another level it changes the level, as before.
- **Normal text**: a new command in the formatting row's More menu, the `/` menu and the note's Insert grid, offered only when the caret's line is a heading or a code block; it does what `Ctrl+Alt+0` does.
- One new string, "Normal text", translated in every shipped catalog; one new interface icon, `pilcrow` (from the vendored lucide-static 1.48.0).

Out of scope: making the `Ctrl+Alt+1..3` keys toggle too (`Ctrl+Alt+0` already exists), and a pressed state for headings in the formatting row.

ROADMAP: none (an enhancement from user feedback).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `rich-text-editing`: a requirement that a heading can be turned back into normal text without a keyboard.

## Impact

- `web/src/app/editorCommands.ts`, a test, `web/src/ui/icons/` (one icon), the locales, `docs/formatting-row.md`. No op, route, setting or dependency; the document model is unchanged (headings and paragraphs already exist), so offline behaviour and convergence are those of any block change.
