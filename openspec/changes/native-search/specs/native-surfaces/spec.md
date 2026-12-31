## ADDED Requirements

### Requirement: Native search on iPhone
With Native screens on, Search on the iPhone (the magnifier in a native list's header) SHALL open a native search screen with the keyboard up. As the person types, it SHALL list the matching tasks as native rows, open ones first, then the matching projects and labels. Matching SHALL be the web search's. Every word and every change SHALL come from the web app.

#### Scenario: Finding a task
- **WHEN** the person taps Search and types "quot"
- **THEN** "Get three quotes for the kitchen" is listed as a native row, and a tap opens its quick sheet

#### Scenario: Completing from search
- **WHEN** the person taps a result's circle
- **THEN** the task is completed and the toast offers Undo

### Requirement: The web command bar behind native search
The last row of native search SHALL open the web command bar with the text typed, for commands, filters, notes and people. When the web app gives no search view (an older server), Search SHALL open the web command bar as before. A locked encrypted account SHALL list nothing.

#### Scenario: A command
- **WHEN** the person types "new label" and taps Search and commands
- **THEN** the web command bar opens with "new label"

#### Scenario: Older server
- **WHEN** the web app gives no search view
- **THEN** Search opens the web command bar
