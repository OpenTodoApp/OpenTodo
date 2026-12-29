# command-palette Specification (delta)

## ADDED Requirements

### Requirement: People in search
While People is on, the palette's Search mode SHALL list the user's saved people under **People**, each with their face and name, and their nickname and the line about them as secondary text. They SHALL match by name, nickname, ways to reach them, the town they live in and the line about them, from local data only, in every workspace; what to remember, gift ideas, dates and details SHALL NOT be searched. Picking one SHALL open their page. A command **Go to People** SHALL open the People page. While People is off neither SHALL be listed, and a deleted person never. A person whose name cannot be decrypted SHALL be listed by the app's placeholder and matched by nothing else; any other field that cannot be decrypted SHALL be neither shown nor matched.

#### Scenario: Open a person
- **WHEN** the user presses Ctrl+K, types "mart" and picks Marta Ferri under People
- **THEN** Marta's page opens

#### Scenario: By phone number
- **WHEN** the user types "5550 142" and Marta's phone number holds it
- **THEN** Marta is listed

#### Scenario: What is private stays out
- **WHEN** the user types a word that is only in what to remember about Marta
- **THEN** she is not listed

#### Scenario: People off
- **WHEN** People is off and the user types "mart"
- **THEN** no person is listed
