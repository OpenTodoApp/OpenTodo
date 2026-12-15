## ADDED Requirements

### Requirement: Links open by a click outside writing
With a mouse or a pen, a plain click (the main button, no modifier key) on a link in the notes editor while the editor does not have focus SHALL open the link as a tap does on a touch screen: a web or mail address in a new tab (in the native apps, the system browser), and a link to a note, task or project in the app. The press SHALL neither focus the editor nor place the caret. While the editor has focus, a plain click SHALL place the caret and Ctrl or Cmd and a click SHALL open the link, as before. Clicks on text that is not a link SHALL still start editing. It reads the page only, so it works offline.

#### Scenario: Click a link in a task's notes
- **WHEN** the user is not writing in a task's notes and clicks the link "the ferry" (https://example.com/ferry)
- **THEN** the address opens in a new tab and the notes are not put into editing

#### Scenario: Click while writing
- **WHEN** the caret is in the task's notes and the user clicks the same link
- **THEN** the caret moves into the link's text and nothing opens
