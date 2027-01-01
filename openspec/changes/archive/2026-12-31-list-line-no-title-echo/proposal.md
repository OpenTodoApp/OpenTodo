## Why

Under the list's add row, the line "→ title" repeats what the field already shows, next to the chips. It is one more thing that changes while a person types.

## What Changes

- The list's line shows the chips only, plus "Type a title" when the line has no title left. The command bar's Add mode keeps its title row.

## Capabilities

### Modified Capabilities

- `natural-language-capture`: "Live preview chips" no longer asks the list's line to repeat the title.

## Impact

`QuickAdd` `LinePreview` only. No op, no server change.
