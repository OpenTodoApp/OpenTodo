# Design

## D1. The card's preview, under the title

A detailed row renders the same `CardNotes` component a board card uses, in the same place (under the title, before the facts), so the text, its two-line clamp, its plain-text conversion (`notesPreview`) and its handling of encrypted notes are one implementation. It is lazy-loaded with the first row or card that shows it, as the card's is. The notes marker (`rowCounts`) is left out of a row that shows the preview, since both say the same thing.

## D2. A row property, not a new setting

The preview is gated by the Detailed layout, which people already pick to see more of each task, and by a new `notes` value in `ROW_PROPERTIES`. That puts the off switch where every other property's is (Show on rows, per view, project, label and built-in view), synced through the existing `hidden_props` preference. No new op field is declared.

## Data model

None. `hidden_props` already holds a list of property names; `notes` is one more value. Older clients filter it out (`ROW_PROPERTIES.includes`) and keep showing no preview. Offline and convergence are those of the existing preference.

## Interface budget

No new chrome row, sidebar destination, scroll region or shortcut. The preview is the task's content, as on a card, not one more property in the details line, and it only appears in the Detailed layout the person chose.

## Size

No dependency. A few bytes in the row; `CardNotes` is already a separate chunk.
