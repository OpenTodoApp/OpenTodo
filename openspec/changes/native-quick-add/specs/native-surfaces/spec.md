## ADDED Requirements

### Requirement: Native quick add on Android
With Native screens on, the frame's add button and the Inbox hold SHALL open a native quick-add sheet on Android. The sheet SHALL:
- rise with the keyboard;
- tint the recognised words and show the chips as the person types;
- offer date, priority, project and label menus that insert the web app's tokens;
- add the task through the web app;
- stay open and empty for the next task.

The words, chips and tokens SHALL come from the web app. The add button in Notes and the parts the native sheet does not offer (notes, voice, files, Log a win) SHALL keep the web sheet, which "More options" opens with the line as typed.

#### Scenario: Add from a native list
- **WHEN** the person taps the add button over the native Today and types "Water the plants"
- **THEN** the sheet is up with the keyboard, send adds the task for today, the toast offers Undo, and the field is empty and focused

#### Scenario: A tool inserts a token
- **WHEN** the person opens Project in the tool row and picks "Home"
- **THEN** the project's token goes in the line, in place of the project the line named if any, and the Home chip appears

#### Scenario: More options
- **WHEN** the person types "Plan the trip" and chooses More options
- **THEN** the web sheet opens with "Plan the trip" in its field
