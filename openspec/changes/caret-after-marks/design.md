# Design

## D1. Inside or outside is what typing takes

Whether the caret at a span's edge is inside is already decided by ProseMirror: the stored marks, else the marks at the caret (bold, italic, strike and code are inclusive, a link is not). `markerDecorations` reads the same thing and draws a marker at the caret's own position before the caret (negative side) when the caret is outside at a span's end, and after it when outside at a span's start. The widget key carries the side, so a widget that changes side is redrawn. The plugin recomputes also when only the stored marks change (Bold turned off at the caret, a step out).

## D2. Stepping out changes the stored marks, not the caret

The end of a line has one document position, so stepping out cannot move the caret: it removes, from what typing takes, the marks whose span ends at the caret. The command runs in a keymap placed before the table plugins and the gap cursor so the first press at the span's end is always the step out; when nothing ends there it declines and the key moves the caret. Right to left the key is ←, read from the editor's direction.

## D3. The row on a line's last word

On a phone there is no arrow key, and a tap at the end of the line lands inside the bold span again. After Bold or Italic from the row adds the mark to a selection that ends at the end of its textblock, the caret collapses to that end with the new mark left out of the stored marks. Elsewhere in a line a tap after the word reaches plain text, so the selection stays as before. Keyboard shortcuts are unchanged: on a computer the arrow key steps out.

## Interface budget

No new control, row, string or shortcut; the markers move by one caret position.
