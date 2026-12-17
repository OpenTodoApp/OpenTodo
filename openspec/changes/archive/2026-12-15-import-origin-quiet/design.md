## Context

The panel's facet lines come from `facetsOf`; the origin is the last part of Where. An import's origin is `{kind: "import", provider, id}`, with a URL only for a Trello card. Remove origin exists in the panel's header menu as one undoable edit (`originRemovedUndoable`).

## Decisions

### D1. Only the panel's Where line changes

`originAtFoot(origin)` is true for an import without a URL. The panel filters that part out of Where and draws "Imported from <app>" as a meta-size, faint line after the notes, above the activity. The words are the existing `originText`. Row details and the task page's facts column read the same `facetsOf` and keep the origin as their last item, where it already sits low. Other unlinked origins (a note, a mail without a link) are not imports and keep their place: the report is about imports.

### D2. Remove origin for many tasks

`originsRemovedUndoable(ids)` writes `origin: null` on every ticked task that has one, in one `applyBatch`, labelled with the existing "{n} tasks changed". The bulk menu offers it from two ticked tasks (one task has it in its panel), when one has an origin and none is a viewer's, beside the move and copy items.

## Data model

None: the existing `origin` field through the op log. Offline and convergent like any field edit.

## Interface budget

One fewer part in the panel's first line for imported tasks, one quiet line lower down. One bulk menu item, shown only when it applies.
