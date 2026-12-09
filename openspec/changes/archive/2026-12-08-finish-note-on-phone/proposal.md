# Proposal

## Why
The floating plus on an open phone note creates another blank note. Hide it while reading or editing a note; automatic saving and Back already finish editing.

## What Changes
- Keep the plus on Notes, hide it on open standalone and daily notes, and keep the tab bar and Back.
- Focus a new blank note's title on phones so typing can begin immediately.
- Out of scope: task capture, desktop controls, native keyboard behavior and note persistence.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `notes-page`: hide the floating add action while a note is open and focus new blank notes.

## Impact
Use the existing route visibility rule for web and native-frame chrome. Keep the one-time focus request in the note editor. Tests stay in existing files. No dependencies, API, schema or environment changes. Refines the shipped `notes-home` roadmap item.
