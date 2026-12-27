## ADDED Requirements

### Requirement: Printing and downloading a note

The open note's menu SHALL offer **Print…**, which prints only the note's title and body as drawn (formulas, diagrams and callouts included), and **Download as Markdown**, which saves `<title>.md` holding the title as a heading and then the note's text. Print SHALL be left out where the window cannot print (the native shells).

#### Scenario: Printing a note
- **WHEN** the user picks Print… in an open note's menu in a browser
- **THEN** the print shows the note's title and body and nothing of the app around it

#### Scenario: Downloading a note
- **WHEN** the user picks Download as Markdown on the note "Kitchen"
- **THEN** a file `Kitchen.md` is saved starting with `# Kitchen`
