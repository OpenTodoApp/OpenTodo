## ADDED Requirements

### Requirement: Native quick add on iPhone
With Native screens on, the frame's add button, the Inbox hold and a section's "+" in a native list SHALL open a native quick-add sheet on iPhone with iOS 17 or later, which shows and does what the native sheet on Android does: it rises with the keyboard, tints the recognised words in their chips' colours, shows the chips, misses, dashed dates and dashed Project and Label chips as the person types, offers the date, priority, project and label tools, adds the task through the web app with Undo, and stays open and empty for the next task. The words, chips and tokens SHALL come from the web app. A locked account, a web app without the view and the add button in Notes SHALL open the web sheet, and "More options" SHALL open it with the line as typed.

#### Scenario: Add from a native list on iPhone
- **WHEN** the person taps the add button over the native Inbox on iPhone and types "Call Sam tomorrow p1"
- **THEN** the sheet is up with the keyboard, "tomorrow" and "p1" are tinted with their chips shown, send adds the task, the toast offers Undo, and the field is empty and focused

#### Scenario: A section's "+" on iPhone
- **WHEN** the person taps the "+" of a project's "Errands" section on iPhone and sends "Buy stamps"
- **THEN** the task is added to the project in the "Errands" section

#### Scenario: A locked account on iPhone
- **WHEN** the account is locked and the person taps the add button on iPhone
- **THEN** the web sheet opens and shows the lock
