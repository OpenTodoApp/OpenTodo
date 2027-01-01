## ADDED Requirements

### Requirement: A section in the project token
Quick add SHALL read `#Project/Section` as a section of a project when no project path of that name exists: the part before the last `/` SHALL name the project as a `#` token does, and the last part SHALL name one of its live sections, exactly, ignoring case, spaces, `-` and `_`. The task SHALL be added to that project and section. A name that fits no section, or several, SHALL leave the token in the title. A sub-project of the same name SHALL win over a section. The web parser and the Go port SHALL read it the same way.

#### Scenario: Add to a section
- **WHEN** the project Home has a section "To buy" and the person types `milk #Home/To_buy`
- **THEN** a task "milk" is added to Home, in the section To buy

#### Scenario: No such section
- **WHEN** the person types `milk #Home/Nowhere` and Home has no sub-project or section of that name
- **THEN** the token stays in the title
