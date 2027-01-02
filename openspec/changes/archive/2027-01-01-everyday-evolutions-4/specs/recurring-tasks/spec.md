## ADDED Requirements

### Requirement: Ordinal weekdays after a month or year count
Quick add and the Repeat field SHALL read an ordinal weekday after a count of months ("every 3 months on the first Sunday", "every other month on the last Monday") as that weekday of every N months, and after one year ("every year on the first Thursday in January", "every year on the last Saturday of March") as that weekday of the month named, January when none is named. A count of years with an ordinal weekday SHALL NOT be read as a rule. The web app and the server SHALL read the same phrases, pinned by the shared quick-add vectors.

#### Scenario: Once a year
- **WHEN** the person types "Annual checklist every year on the first Thursday in January"
- **THEN** the task repeats "every 1st thursday of january"

#### Scenario: Every other month
- **WHEN** the person types "Water filter every other month on the last Monday"
- **THEN** the task repeats "every 2 months on the last monday"
