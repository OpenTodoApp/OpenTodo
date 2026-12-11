## ADDED Requirements

### Requirement: No floating add action on an open phone note
Below 768 px, while a standalone or daily note is open, the floating add action SHALL be hidden, including when its chrome is drawn by the native frame. The tab bar and the note's Back action SHALL remain. Back SHALL return to Notes without creating another note, retaining pending title and body edits through the existing automatic save, locally and offline; edits SHALL sync and converge through the existing note operations. On Notes without an open note, the plus SHALL start a note and a new blank note's title SHALL receive focus for typing. Desktop controls and task capture SHALL keep their existing behavior.

#### Scenario: Back after typing
- **WHEN** a person on a 390 px phone edits a new note's title and body and immediately activates Back
- **THEN** no floating plus is offered while editing, Notes opens with its plus restored, and the same note retains the final title and body

#### Scenario: Offline and read-only notes
- **WHEN** a person opens an existing note offline, whether editable or read-only
- **THEN** no floating add action is offered, Back returns without creating a note, read-only content cannot be edited, and any allowed edits survive reopening and sync normally when connectivity returns

#### Scenario: Daily note
- **WHEN** a person opens a daily note on a phone
- **THEN** the floating add action is hidden and Back remains available

#### Scenario: Start the next note
- **WHEN** a person returns to Notes and activates its plus
- **THEN** one new blank note opens with title focus and no floating add action
