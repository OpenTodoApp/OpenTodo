# Design

## D1. Chosen layout

"D · Studio" from the second prototype round (page "Giro 2" of the notes canvas), on top of the Foglio sheet. Not chosen: "E · Casa delle note" (a home page of cards for capture, the week's journal and tasks in notes) and "F · Binari" (a + beside every line and a rail of tools); F's journal month in the sidebar is taken.

## D2. Insert bar

Only in an editable standalone note, outside Markdown mode. Each button runs the editor command of the same name, so it does what "/" does. The bar keeps one line and never scrolls sideways (reflow at 320 px): every name when they fit; with a mouse, icons named in tooltips when only they fit; else as many names as fit, the rest in More. In daily notes the Versions button stays (no Details there yet). More opens a dialog (a sheet on a phone) listing every command available at the caret, as a grid of icon and name. The labels are the commands' own names: no new words to translate.

## D3. Details

A button in the note's actions (panel-right icon) shows or hides the panel; the device remembers the choice on a computer (a phone opens Details as a sheet each time). Beside the note when the panel is at least 720 px wide, else over the note's end without a scrim. While it shows as a column, the outline leaves the note's own column for the panel. Outline lists the headings and scrolls to one; Links lists what the note links to and what links to it; Versions lists the server's versions and opens the versions dialog at the chosen one (online only); Info counts words and tasks made from the note, and shows created and last changed. On a phone Details is a sheet. Lazy chunk.

## D4. Journal month

The month (the journal's own CalendarGrid with dots) under the Notes space's pinned and recent notes, hidden when the sidebar is collapsed. A day opens its daily note, as in the journal.
