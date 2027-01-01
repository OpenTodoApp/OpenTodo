# Design

## D1. One flag on the habit, off by default

`habit_ask_note` is a boolean on the habit's task (the series), declared once in the op schema, default false. It is the habit's setting, so it syncs and converges like `habit_ask`: last writer wins per field, offline edits apply on sync. The check-in path (`checkInWithUndo`, and `pickDay` for "Slipped") reads it from the device's row and calls `offerNote` only when it is true. Default false is what makes "not by default" hold for the habits that exist: nothing is migrated, and an old record's note stays.

An older client does not know the field and keeps asking after every check-in; that is its old behaviour and harms no data.

## D2. The skip

The line keeps its Enter / Escape / blur rules. Beside it, and beside the touch screen's **Add a note**, a small ghost **×** with the name **Not now** closes it (`closeNote`). On a computer the line used to stay until focused; now it goes with one click without moving focus there first.

## Interface budget

No new row of chrome, no task property, no sidebar entry, no scroll region, no shortcut. The form gains one checkbox among the habit's options, before Remind me. Not a new screen or pattern, so no workbench proposal.

## Data model

Additive task field `habit_ask_note` (bool, default false), not content. No image size or memory effect.
