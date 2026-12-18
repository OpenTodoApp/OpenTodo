# Design

## D1. One row, two places, no strength setting

Three ways were drawn as a clickable prototype (Veil, Header, and Rest: the picture only when Today is empty) at phone and desktop size, light and dark. The maintainer chose to offer Veil and Header, off by default, with Header recommended. The contributor's slider (5 to 50 percent) and second layout are left out: the strength is fixed where text stays readable in both themes, so there is nothing to tune.

The prototype served as the workbench proposal: the maintainer chose from it before this was built (docs/design-system.md, "Proposing a design"). No proposal story is kept.

## D2. Veil

A fixed `::before` on the shell draws the picture, blurred (24 px), behind everything (`isolation: isolate`, `z-index: -1`). The same layer lays a veil of the canvas (70 %) over it, so about a third of the picture shows. The sidebar column, the content frame and the phone's list drop their fill to let it through; bars, cards, menus, dialogs and drawers keep their solid colours, so nothing scrolls visibly under a bar. The sidebar's sticky group headers drop their fill with the column.

## D3. Header

Only the head of a day page carries the picture: the desktop day header (`data-page-head="day"`) and the phone's day head (`data-phone-head` with `data-day-head`). It stops being sticky, gains room above the title, and inside it the text, muted, accent and hover tokens turn white so the title, date line, briefing and actions keep their contrast on the scrim. The list below is untouched.

## D4. The picture stays on the device

The file is decoded with `createImageBitmap` and redrawn on a canvas as a JPEG of at most 1600 px, so nothing of the original file (metadata, SVG script) is kept. Only a `data:image/jpeg` value is ever drawn. A file over 15 MB, an SVG or anything that is not a raster picture is refused with a message, as is a picture device storage cannot keep.
