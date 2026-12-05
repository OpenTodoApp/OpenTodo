# Proposal

## Why

GitHub issue [#2085](https://github.com/OpenTodoApp/OpenTodo/issues/2085), part 1: an image embedded in notes or a comment is held to a fixed height of 384 px. A phone screenshot (1170 × 2532) in a 604 px wide note shows 177 px wide, with the rest of the line empty, too small to read its text. The specs say an embedded image is shown, but not how big, so the cap was never a decision.

## What Changes

- An embedded image is shown at its own size, at most as wide as the text, with its height following its proportions: never a fixed height, never cropped or stretched. Portrait, landscape and square pictures are treated alike.

Out of scope: the other parts of #2085, embedding an attachment that is already uploaded with one action, and inline PDF and audio. Each is its own decision.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `attachments`: "Embedded attachments" says how an embedded image is sized.

## Impact

- `web/src/app/Markdown.tsx` (`EmbeddedImage`'s classes), its test, `docs/formatting.md`. The same component draws images in the editor, in read-only Markdown and in comments, on the web and phone layouts.
- No new string, op, route, setting or dependency. Interface budget unchanged: no chrome, property, destination or scroll region is added; a long picture makes the note longer, inside the scroller it already has.
