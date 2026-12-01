# Proposal

## Why

Issue #2402: in a list's quick add, the calendar button opens a calendar with no border, no fill and no depth, drawn across the whole width under the line, and a click outside it does not close it. The Priority, Project and Label buttons open their lists at the start of the field, far from the button that opened them, as wide as a picker and with tall rows. The Reschedule menu is wider than its four words. Floating lists keep the browser's default scrollbar, a light one under a dark theme chosen on a light system.

Every anchored popover already shares one surface class, but its shadow is one light slate layer that does not show on the dark canvas, menu rows are 36 px tall, and the note search, the notes editor's `/`, `@` and `[[` lists and the calendar's "+N more" list each draw their own mix of radius, edge and shadow.

## What Changes

- **One floating surface.** Every menu, popover, picker and suggestion list is drawn with the overlay surface class: the popover fill, the strong edge, the popover radius and the third elevation. The hand-made floating lists (note search suggestions, the editor's lists, the calendar's "+N more") move onto it.
- **Elevation in both themes.** The second and third elevations become a close and a far layer whose colour is a theme token (`--ot-shadow-near`, `--ot-shadow-far`), slate in light and black in dark, so a floating surface also reads on a dark canvas.
- **Compact rows.** A menu item, a suggestion and a picker option is 32 px tall with a mouse, with 8 px side padding inside the surface's 4 px inset; on touch, rows keep their present height. One component class, `pop-option`, draws a floating list's row; the active option uses the selected surface everywhere. Shortcut hints no longer make a row taller. The Reschedule menu and a row's Priority menu are narrower.
- **Anchored to the button.** In a list's quick add, the calendar opens as a floating panel under the calendar button (a non-modal `FloatingPanel` in the overlay module, placed by Floating UI like a Popover) and closes on a press or the focus leaving the quick add line and the panel, Escape or the button; the focus stays in the field. The Priority, Project and Label buttons open their suggestions next to the button; a token typed by hand keeps its list under the field.
- **Scrollbars.** Floating surfaces, sheets, menus and listboxes scroll with a thin scrollbar in the theme's control edge, set with standard CSS only, so overlay scrollbars stay overlay scrollbars and forced colours keep the system's. `color-scheme` follows the chosen theme, so native scrollbars and controls match it.
- No new op field, entity, route, setting, dependency or shortcut. Not **BREAKING**.

Out of scope: the phone's quick add sheet and its date tool (unchanged, inside the sheet), the quick add palette's When picker (it stays under the rows, inside the palette's own surface), the content of the pickers (labels, order, wording), dialogs and toasts beyond their shared elevation, and the page and list layout owned by other changes.

Roadmap: a row under "UX polish (2026-11 feedback)". [ROADMAP.md](../../../ROADMAP.md)

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `design-system`: floating surfaces, compact floating rows, elevation in both themes and floating scrollbars.
- `natural-language-capture`: the line's calendar and field-button suggestions float next to their button.

## Impact

`web/src/index.css` (tokens, `pop-option`, scrollbars, `color-scheme`), `web/src/ui/overlay/FloatingPanel.tsx`, `web/src/ui/Menu.tsx`, `web/src/ui/Combobox/Combobox.tsx`, the quick add line (`QuickAdd.tsx`, `quickadd/LineDatePicker.tsx`, `quickadd/LineTools.tsx`, `TokenSuggest.tsx`, `quickadd/TickedSuggest.tsx`) and the hand-made lists (`notes/NoteSearchField.tsx`, `EditorChrome.tsx`, `calendar/DayColumn.tsx`), the Reschedule and row Priority menus. No server change.
