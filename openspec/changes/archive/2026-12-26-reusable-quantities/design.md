# Design

## D1. The quantity is read from the title

A quantity is a number (`1`, `1.5`, `1,5`, `0.25`, `½`, `¼`, `¾`; not `00` or a lone `0`) alone, followed by a unit or a multiplier (`g gr kg mg l lt dl cl ml oz lb lbs pc pcs pz pkt pack packs st stk stück x ×`, any case, with or without a space), or a multiplier followed by a number (`x2`, `× 2`), at the end of the title, else at its start. White space is collapsed and one trailing full stop dropped first. It is split off only when the name left has a letter and is not a unit alone, so "2024" and "6 dl" stay names. The end is tried first, with the shortest name, so "Milk × 2" is Milk and "× 2".

The pattern is written once in each language with plain spaces and ASCII digits, so JavaScript's `iu` regular expression and Go's RE2 with `(?i)` read the same captures (both leftmost-first). The shared vectors pin it.

A fixed unit list keeps names like "Pizza 4 stagioni" or "Milk 2 bottles" whole: a word that is not a unit is part of the name. The list is small on purpose; a missed unit only means the item does not match, as today.

Considered: a separate `quantity` field. It would need an op field, the server's schema, the native rows, CalDAV and exports, for the same result on screen. Kept in the title, the quantity reaches every surface for free, and nothing is stored that the title does not already hold.

## D2. Matching and retitling

`itemKey(title)` is the normalized name without its quantity; `findMatch` and the reopenable items compare it instead of the whole title. `retitle(current, typed, state)` is the matched item's new title or none:

- typed with no quantity: a ticked item with a quantity becomes its name alone; anything else stays;
- typed with the same quantity (compared normalized, without spaces, `,` read as `.`): stays;
- otherwise the item's own name with the typed quantity, where it was typed (before or after).

The item's name keeps its own spelling; only the quantity changes. The reopen writes the title in the same batch as the completion, so Undo restores both. An open item's new quantity is its own undoable batch ("Changed to Cream 6 dl"). A pasted list retitles each line's item in the one batch it reopens.

Duplicate collapse still compares whole normalized titles: two open "Cream 3 dl" and "Cream 6 dl" are kept, since removing one would drop a quantity someone typed.

Data model: none. The title is an existing field, written through the op log as any edit; offline the device matches its own rows, and concurrent edits converge by the title's last-writer-wins.

## D3. Suggestions

The ticked items are listed by name (`splitQuantity(title).name`), one per item key, and matched on the name of what was typed, so "milk 2 l" still lists Milk. A pick adds the item's name with the typed quantity, which then reopens it through D2.

## Interface budget

No screen changes layout: one toast message is added, no chrome, property, destination, scroll region or shortcut.
