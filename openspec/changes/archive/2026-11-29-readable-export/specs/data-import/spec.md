# Spec Delta

## ADDED Requirements

### Requirement: CSV cells written for spreadsheets
The CSV import SHALL undo the formula guard spreadsheet writers add: a cell that starts with `'` followed by any number of `'` and one of `=`, `+`, `@`, a tab or a carriage return SHALL lose one leading `'`; any other leading `'` SHALL stay. A labels cell SHALL also accept names in quotes, so a name holding a comma stays one label (`Home, "Errands, town"`); a cell without quotes is split on commas as before. Parsing writes nothing by itself, so offline behaviour and convergence are those of any import.

#### Scenario: Guarded title
- **WHEN** a CSV row has the title `'=1+1 is two`
- **THEN** the task is titled `=1+1 is two`

#### Scenario: Apostrophe kept
- **WHEN** a CSV row has the title `'quoted'`
- **THEN** the task is titled `'quoted'`

#### Scenario: Label with a comma
- **WHEN** a CSV row has the labels cell `Home, "Errands, town"`
- **THEN** the task gets the two labels `Home` and `Errands, town`
