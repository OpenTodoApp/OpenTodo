## ADDED Requirements

### Requirement: Latvian capture without interface translation
The parser SHALL bundle Latvian independently of interface catalogs. It SHALL activate Latvian for a browser preference such as lv-LV or a device quick-add override containing lv, retain English, and offer the native name Latviešu in quick-add settings without offering Latvian as an interface language. Parsing SHALL work offline and store resolved task values through the existing operation and convergence rules.

#### Scenario: Latvian browser with English interface
- **WHEN** the interface is English, browser preferences include lv-LV, and the line is Zvanīt rīt plkst. 15:30
- **THEN** the title is Zvanīt and the due date is tomorrow at 15:30, without a network request

#### Scenario: Explicit device override
- **WHEN** the browser prefers English and the quick-add override is lv
- **THEN** Latvian and English are active and Latvian numeric dates use day-month unless date preferences override it

#### Scenario: Latvian is inactive
- **WHEN** only English is active and the line is Zvanīt rīt
- **THEN** the line remains the title with no parsed due date

#### Scenario: Repeat and reminder parity
- **WHEN** the shared Latvian vectors are parsed by TypeScript and Go with the same reference date and languages
- **THEN** both produce identical dates, canonical English recurrence rules, reminders and deadlines

#### Scenario: Names and dates stay literal when quoted
- **WHEN** the line is Izlasīt "Rīt"
- **THEN** the title is Izlasīt Rīt and no due date is set

#### Scenario: Dotted intervals with a weekday
- **WHEN** today is 2026-12-02 and the line is Uzinstalēt atjauninājumu klāsterī katru 2. nedēļu pirmdienā
- **THEN** the title is Uzinstalēt atjauninājumu klāsterī, the first date is 2026-12-07, and the task repeats every two weeks on Mondays
- **AND** missing diacritics in nedeļu produce the same result

#### Scenario: An explicit start date retains the recurrence weekday
- **WHEN** today is 2026-12-02 and the line is Pārbaudīt klāsteri rīt katru 2. nedēļu pirmdienā
- **THEN** the due date is 2026-12-03 and the stored rule is every 2 weeks on monday

#### Scenario: Every-other weeks retain their weekdays
- **WHEN** today is 2026-12-02 and the line is Darīt rīt katru otro nedēļu pirmdienā un piektdienā
- **THEN** the title is Darīt, the due date is 2026-12-03, and the stored rule is every 2 weeks on monday, friday

#### Scenario: A deadline prefix before a timed date
- **WHEN** the line is Darīt līdz pirmdienai plkst. 15:30
- **THEN** the title is Darīt and Monday at 15:30 is the due date and time, with no deadline

#### Scenario: Someday in Latvian
- **WHEN** the line is Iemācīties burāt kaut kad with Latvian active
- **THEN** the title is Iemācīties burāt and the task is parked in Someday
- **AND** if the line also contains rīt, the task is due tomorrow and kaut kad stays in the title instead

#### Scenario: Monthly ordinal dates stay monthly
- **WHEN** the Latvian line ends with katru 2. or katru 2. pirmdienu mēnesī
- **THEN** the rules remain every 2nd and every 2nd monday respectively, not two-day or two-week intervals

#### Scenario: Existing offline creation and sync
- **WHEN** a Latvian line is parsed offline and the user saves it
- **THEN** the existing task writer stores resolved fields locally through ops and syncs those fields on reconnect, without parsing the original line again
