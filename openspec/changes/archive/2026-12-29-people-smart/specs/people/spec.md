## ADDED Requirements

### Requirement: Circles that fill themselves
A circle SHALL hold the people put in it or, when it has conditions, exactly the people who meet all of them: being in a circle whose people were chosen, living in a place (ignoring case, accents and repeated spaces), not having been in touch for a number of days, having something open with them, of any kind or of one, and having a birthday within a number of days. Archived people and people who have died SHALL not be in one. Who is in it SHALL be worked out on the device, offline and with end-to-end encryption too, and follow every change without the circle being touched. The conditions SHALL be content, encrypted as the name is. Such a circle SHALL have no rhythm, and nobody SHALL be put in it or taken out by hand. A condition the client does not know SHALL leave the circle empty.

#### Scenario: It keeps itself
- **WHEN** a circle holds who lives in Berlin and was not in touch for 90 days, and the user marks Lena, who is in it, as in touch today
- **THEN** Lena leaves the circle at once, on every device

#### Scenario: Chosen again
- **WHEN** a circle with Tom in it is made to fill itself and later to be chosen again
- **THEN** Tom is in it

#### Scenario: Without a condition
- **WHEN** the user chooses By conditions and no condition
- **THEN** the circle cannot be saved

### Requirement: Circles that fill themselves outside the app
The API SHALL keep a circle's conditions as `rule`, refusing with 400 `invalid_input` what is neither empty nor a JSON object of at most 2,000 bytes. `ot people circle` SHALL set and take away each condition, and `ot people circles` SHALL list the people who meet them. `list_people` SHALL name such a circle with its conditions as untrusted text and the ids of the people in it an AI app may see, and leave it out when there is none; naming it in `circle_ids` SHALL read as `not_found`.

#### Scenario: In the terminal
- **WHEN** the user runs `ot people circle "In Berlin" --lives-in Berlin` and then `ot people circles`
- **THEN** In Berlin lists everybody who lives in Berlin

#### Scenario: Only a hidden person meets it
- **WHEN** the only person who meets a circle's conditions is hidden from AI apps
- **THEN** no answer names the circle
