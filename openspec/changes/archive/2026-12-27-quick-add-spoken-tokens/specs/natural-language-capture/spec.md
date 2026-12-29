## ADDED Requirements

### Requirement: Spoken projects and labels at the end of a line
The parser SHALL read a project word (English `project`, or its bundled equivalent in each active language) followed by the full name of an existing, non-archived, non-deleted project as that project, as `#name` would, and a label word (English `label` or `tag`, or a bundled equivalent) followed by the full name of an existing, non-deleted label of the account as that label. The name SHALL be compared ignoring case, accents, spaces, dashes, underscores and closing punctuation, SHALL be up to six words with the longest name that fits first, and SHALL never be a prefix. Like a now word, the phrase SHALL count only after the last title word: after it the line SHALL hold only other recognised attributes, dates and times, or nothing; a phrase followed by a title word or quoted text, a name that fits no project or label, and every phrase on a line read without the account's labels (for a label) SHALL stay in the title. A `#name` on the line SHALL win over a spoken project, and a spoken label already typed as `@name` SHALL not be added twice. Its words SHALL leave the title and show the project's or label's chip, which can be dismissed like any other. Parsing stays pure and offline, and the web and server parsers SHALL agree, checked by the shared vectors.

#### Scenario: Dictated line
- **WHEN** a project "Home" and a label "urgent" exist and the user dictates `Buy milk, project home. label urgent`
- **THEN** the task is titled `Buy milk,` in project Home with the label "urgent"

#### Scenario: A name of several words
- **WHEN** a project "Move house" exists and the user enters `Pack boxes project move house`
- **THEN** the title is `Pack boxes` and the task is in "Move house"

#### Scenario: Ordinary titles stay text
- **WHEN** the user enters `Write the project Home plan` or `Print the label for the box`
- **THEN** the title keeps every word and no project or label is set

#### Scenario: Unknown or partial names stay text
- **WHEN** no project is named "Garden" and the user enters `Call Anna project Garden`, or `Read project Hom` while "Home" exists
- **THEN** the title keeps every word and the task goes to the context's default project

#### Scenario: Another language
- **WHEN** Italian is active and the user enters `Comprare il latte progetto Home etichetta urgent`
- **THEN** the title is `Comprare il latte`, in project Home with the label "urgent"

#### Scenario: Dates and now after it
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Call the bank project Home tomorrow`, or `Call Anna now project Home`
- **THEN** the first is due 2026-10-10 and the second today at 16:05, both in project Home with their words out of the title
