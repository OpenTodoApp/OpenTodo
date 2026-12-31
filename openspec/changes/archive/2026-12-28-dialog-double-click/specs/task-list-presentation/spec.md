## MODIFIED Requirements

### Requirement: A click selects the row, a second click edits its title
With a fine pointer at a viewport width of at least 768 px, a mouse, trackpad or pen press on the row followed by its click SHALL be the pointer path for selection and editing. Clicking the title or empty area of a previously unselected row SHALL select it with focus on the list. Where a task shows beside the list (the side panel of `web-app` "Task details in a side panel", the Inbox's split of `inbox-triage` "Inbox list and detail") the selected task SHALL show there. An explicit click can reopen a closed side panel as specified in `web-app`. A separate title click whose press began on the selected row SHALL edit it in place ("Inline title editing") where the list has the inline editor and the task is writable. Clicking the empty area of an already selected row otherwise leaves it selected, and shows it beside the list as a first click does. A row counts as selected by click, `j`/`k`, the arrow keys, returning from the task page, or opening from the panel.

This SHALL apply to the list layout of the Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, projects, labels and places. Board cards, the Filter view, saved views, Next and Waiting SHALL select on a first click in the same way; a second click there SHALL change nothing. The calendar's Day, Week, Month and Plan, the timeline, dashboards, the review screens and Close the day keep their own clicks.

A double-click on a task row of those lists or a board card SHALL open the task's page, or the task dialog while "Open tasks: In a dialog" shows tasks there (as the calendar's double-click does; GitHub issue #3808), including when the side panel or the Inbox's split is shown, unless the account has switched off "Double-click opens the page" in Settings → Appearance → Task details: that switch, on by default and shown while Open tasks is In a side panel, is the synced `user_prefs.panel_page` ("never" when off), written as one op that works offline and converges by last-writer-wins; while it is off and the side panel is shown, a double-click SHALL show the task in the side panel and Enter on the task the panel already shows SHALL keep it there (GitHub issue #3311). The second click of a double-click SHALL do nothing of its own, so a double-click on a row that was not selected never shows a title field; a double-click on the selected row whose first click turned the title into a field SHALL open the page and close the field with nothing changed. A double-click on a row's controls (the checkbox, the chevron, the selection box, the revealed actions, the disclosure, the edit bar) SHALL keep their own meaning, and a double-click inside a title already being edited SHALL select a word and open nothing.

Shift or Ctrl/⌘ clicks and Select mode SHALL keep ticking rows, a press that moves into a drag or a swipe SHALL not select or edit on release, and a row's controls keep their actions. Enter or Space on the row's open control, assistive-technology activation of it, and a click without a matching pointer press SHALL open the task as Enter does. A finger tap, including on a hybrid device with a fine pointer connected, and a click below 768 px SHALL open the task as before. The destination is the page, the side panel or the Inbox's split where they show. The keyboard SHALL be unchanged: Enter opens the task, `F2` edits the title, → shows the details and `a` adds a subtask. This rule SHALL be what a click does under the account's "Select, then edit the title", the server's default until the owner changes it; under "Open details" a click SHALL open the task as Enter does ("Click a task to: the account's choice and the server's default"). Selection works offline and performs no data write.

#### Scenario: First click selects in Today
- **WHEN** Today is shown with the task page preference on a 1280 px screen with a mouse, and the user clicks the title of "Pay rent", which is not selected
- **THEN** "Pay rent" is the selected row with focus on its open control, no title field opens and no page opens

#### Scenario: Second click edits
- **WHEN** "Pay rent" is selected and, a moment later, the user clicks inside its title
- **THEN** the title becomes a text field with the caret where the user clicked

#### Scenario: Same rule beside the side panel
- **WHEN** a user with the side panel open clicks the title of "Call the bank" in a project, then clicks it again a moment later
- **THEN** the first click selects the row and shows "Call the bank" in the panel, and the second turns its title in the list into a text field

#### Scenario: Same rule in the Inbox split
- **WHEN** the Inbox shows its split on a 1440 px screen with the task page preference and the user clicks the title of "Book the dentist" twice, a moment apart
- **THEN** the first click shows it in the pane beside the list, and the second edits its title in place

#### Scenario: Selected with the keyboard
- **WHEN** the user selects "Pay rent" with `j` and then clicks its title
- **THEN** the title becomes a text field at once

#### Scenario: Double-click opens the page
- **WHEN** the user double-clicks the title of "Pay rent", which is not selected, in a project
- **THEN** the task's page opens at `/task/<id>`, and no title field was shown

#### Scenario: Double-click on the selected row
- **WHEN** "Pay rent" is selected and the user double-clicks its title
- **THEN** the task's page opens, and the title is unchanged

#### Scenario: Selecting a word while editing
- **WHEN** a title is already being edited in place and the user double-clicks a word in its field
- **THEN** the word is selected and no page opens

#### Scenario: Empty area
- **WHEN** the user clicks a row in the space between its title and its project name, then clicks the same place again
- **THEN** the first click selects the row, the second keeps it selected and shows it beside the list where a side panel or the Inbox's split shows tasks (`row-edit-action`), and no title field or page opens

#### Scenario: A drag from the selected row
- **WHEN** "Pay rent" is selected in a manually ordered project and the user presses its title, drags it two rows down and releases
- **THEN** the task moves, and no title field opens

#### Scenario: Ticking is unchanged
- **WHEN** "Pay rent" is selected and the user Ctrl+clicks its title
- **THEN** the row is ticked, and no title field opens

#### Scenario: Board card
- **WHEN** the user clicks a card on a project's board with the task page preference, then clicks it again
- **THEN** the card is selected and no page opens; Enter or a double-click opens its page

#### Scenario: Filter view
- **WHEN** the user clicks a result in the Filter view with the task page preference
- **THEN** the result is selected and no page opens

#### Scenario: Screen reader activation
- **WHEN** a screen reader user moves to the row of "Pay rent" and activates its open control
- **THEN** the task opens as with Enter, and no title field opens

#### Scenario: Tap on a phone
- **WHEN** the user taps the title of "Pay rent" on a 390 px wide touch screen
- **THEN** the task's page opens as before

#### Scenario: Enter still opens
- **WHEN** a row is selected with a click and the user presses Enter
- **THEN** the task opens: its page, or the side panel or the Inbox's split where they show

#### Scenario: Open details as the account's choice
- **WHEN** the account's "Click a task to" is "Open details" and the user clicks the title of "Pay rent", which is not selected, with the task page preference
- **THEN** the task's page opens as with Enter, and no title field opens

#### Scenario: An old device preference is ignored
- **WHEN** a device had stored the old device preference "Click a task to" as "Expand the row" and the account follows the server's default, "Select, then edit the title"
- **THEN** a click selects the row and a second click edits its title, and no details expand under it

#### Scenario: Double-click kept in the side panel
- **WHEN** Open tasks is In a side panel, "Double-click opens the page" is off, and the user double-clicks "Call the plumber" and then presses Enter
- **THEN** the side panel shows "Call the plumber" and no task page opens

#### Scenario: Double-click opens the dialog when tasks open in one
- **WHEN** Open tasks is In a dialog on a 1280 px screen and the user double-clicks the title of "Pay rent" in a project
- **THEN** "Pay rent" shows in the dialog over the project, and no page opens
