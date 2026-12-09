# Spec Delta

## MODIFIED Requirements

### Requirement: Attribute tokens
The quick-add line SHALL recognise `#<name>` as a project reference, `@<name>` as a label, `/<name>` as a section reference, `p1`–`p4` as a priority (1 highest, 4 lowest), `+<duration>` (`+30m`, `+2h`, `+1h30`) as a duration estimate in minutes, and `<spent>/<estimate>` (`30m/2h`, `1h/1h30`, `45min/2h`) as time already spent and an estimate, where both parts carry a unit. A `#` token SHALL match a non-archived, non-deleted project by case-insensitive name, exact match first and unique prefix second; a token that matches no project SHALL stay in the title unchanged. A `/` token SHALL follow "Section tokens": `/Section`, matched against live sections and never guessed across projects when a project is known; a lone `/` SHALL stay in the title. Recognised tokens SHALL be removed from the title and surrounding whitespace collapsed. Time spent SHALL become one closed time entry ending at creation, written in the same batch as the task.

#### Scenario: Full line
- **WHEN** the user enters `Meeting with Sarah #work @call p1 +30m` and a project named "Work" exists
- **THEN** the created task has title `Meeting with Sarah`, project "Work", labels `["call"]`, priority 1 and estimate 30 minutes

#### Scenario: Unknown project token stays literal
- **WHEN** the user enters `Read #ambiguous` and no project name starts with "ambiguous"
- **THEN** the title is `Read #ambiguous` and the task goes to the context's default project

#### Scenario: Ambiguous prefix is not guessed
- **WHEN** projects "Home" and "Homework" exist and the user enters `Fix sink #hom`
- **THEN** the token is not resolved, the title keeps `#hom`, and the preview shows no project chip

#### Scenario: Spent and estimate
- **WHEN** the user enters `Draft the offer 30m/2h` at 10:00
- **THEN** the task has title `Draft the offer`, estimate 120 minutes and one closed entry from 09:30 to 10:00, the preview shows a "Spent 30 min" chip beside the estimate chip, and the row reads `30m / 2h`

#### Scenario: Plus stays an estimate only
- **WHEN** the user enters `Draft the offer +30m`
- **THEN** the task has estimate 30 minutes and no time entry

#### Scenario: Dates are not durations
- **WHEN** the user enters `Pay rent 30/12` in a day-month language
- **THEN** `30/12` is a date and no entry is created, because both parts of a spent token need a unit

#### Scenario: Same in every language
- **WHEN** the line `Angebot schreiben 30m/2h` is parsed with German active, or `Rédiger l'offre 1h/2h` with French active
- **THEN** the result is 30 (or 60) minutes spent and a 120-minute estimate, while `Réunion 15h` with French active still means a meeting at 15:00, and every case is in the shared vectors run by the web and server parsers

#### Scenario: A section token
- **WHEN** the project "Work" has a section "Backlog" and the user enters `Draft the proposal /Backlog`
- **THEN** the task has title `Draft the proposal`, project "Work" and section "Backlog", and the token leaves the title

#### Scenario: A lone slash is text
- **WHEN** the user enters `Plan Q3 / Q4`
- **THEN** the title is `Plan Q3 / Q4` and no section is set

### Requirement: Multi-language vocabulary
Date, time, recurrence and reminder vocabulary SHALL be bundled for English, German, French, Italian, Spanish, Portuguese, Dutch, Turkish, Polish and Russian, available with no network. A community language (OpenSpec `localization` "Community languages") MAY have no vocabulary. The active set SHALL be the interface language (OpenSpec `localization`) when not `system`, then the browser's bundled preferred languages, with English always active, overridable in Settings on the device. Attribute tokens (`#`, `@`, `/`, `p1`–`p4`, `+`) SHALL be language-independent. The stored rule SHALL always be the canonical English form.

#### Scenario: German phrase
- **WHEN** the browser language is `de` and the user enters `Zahnarzt nächsten Mittwoch um 15 Uhr`
- **THEN** the task is due next Wednesday at `15:00` with title `Zahnarzt`

#### Scenario: English always works
- **WHEN** the browser language is `it` and the user enters `Pay rent tomorrow`
- **THEN** the task is due tomorrow with title `Pay rent`

#### Scenario: Unsupported language falls back
- **WHEN** the browser language is one with no bundled vocabulary
- **THEN** English vocabulary is active, attribute tokens still work, and no error is shown

#### Scenario: Interface language comes first
- **WHEN** the browser language is `en-US`, the interface language is Spanish and the device has no language override
- **THEN** the active languages are Spanish then English, `Pagar alquiler mañana` is due tomorrow, numeric dates read day-month while the date format is `system`, and dictation listens in Spanish

#### Scenario: Device override still wins
- **WHEN** the interface language is Spanish and the device's quick-add languages are set to German only
- **THEN** the active languages are German then English

#### Scenario: Recurrence in each language
- **WHEN** the user enters `jeden Montag`, `tous les lundis`, `ogni lunedì`, `cada lunes`, `toda segunda-feira` or `каждый понедельник` after a title, with that language active
- **THEN** the rule is `every monday` in every case

#### Scenario: French interval with completion
- **WHEN** the browser language is `fr` and the user enters `Changer le filtre tous les 3 jours après achèvement`
- **THEN** the rule is `every 3 days after completion` and the title is `Changer le filtre`

#### Scenario: Reminder in each language
- **WHEN** the user enters `rappelle-moi 30 min avant`, `ricordamelo 30 minuti prima`, `recuérdame 30 minutos antes`, `lembre-me 30 minutos antes` or `напомнить 30 минут заранее` after a timed task, with that language active
- **THEN** a relative reminder with offset −30 minutes is created in every case

#### Scenario: Dutch phrase
- **WHEN** Dutch is active, today is Friday 2026-10-09 and the user enters `Tandarts volgende woensdag om 15 uur`
- **THEN** the task is due `{date: "2026-10-14", time: "15:00"}` with title `Tandarts`

#### Scenario: Dutch half hour
- **WHEN** Dutch is active and the user enters `Bellen morgen om half 4 's middags`
- **THEN** the task is due tomorrow at `15:30` with title `Bellen`

#### Scenario: Dutch recurrence and reminder
- **WHEN** Dutch is active and the user enters `Filter vervangen elke 3 dagen na voltooiing`, then `Overleg morgen om 10 uur herinner me 30 minuten van tevoren`
- **THEN** the first rule is `every 3 days after completion` with title `Filter vervangen`, and the second task has a relative reminder with offset −30 minutes

#### Scenario: Dutch abbreviation needs a date context
- **WHEN** Dutch is active and the user enters `Bel ma`, then `Bel ma om 9 uur`
- **THEN** the first task has no due date and the title `Bel ma`, and the second is due next Monday at `09:00` with the title `Bel`

#### Scenario: Weekday before a date
- **WHEN** Dutch is active and the user enters `Vergadering ma 1 mrt`, or English is active and the user enters `Meeting Monday, March 3`
- **THEN** the task is due on that date (1 March, 3 March) with the title `Vergadering` or `Meeting`

#### Scenario: Dutch words inactive
- **WHEN** only English is active and the user enters `Fix the door over lunch`
- **THEN** no attribute is parsed and the title is `Fix the door over lunch`

#### Scenario: Same result in Go
- **WHEN** the shared vectors' Dutch rows run through the server's quick-add parser
- **THEN** every row produces the same title, due, recurrence and reminder as the web parser

#### Scenario: Russian date and time
- **WHEN** Russian is active, today is Friday 2026-10-09 and the user enters `Позвонить врачу в следующую среду в 15:00`
- **THEN** the task is due `{date: "2026-10-14", time: "15:00"}` with title `Позвонить врачу`

#### Scenario: Russian recurrence and reminder
- **WHEN** Russian is active and the user enters `Заменить фильтр каждые 3 дня после выполнения`, then `Встреча завтра в 10:00 напомнить 30 минут заранее`
- **THEN** the first rule is `every 3 days after completion` with title `Заменить фильтр`, and the second task has a relative reminder with offset −30 minutes

#### Scenario: Russian deadline
- **WHEN** Russian is active and the user enters `Отправить заявление до пятницы`
- **THEN** the task has no due date, has a deadline on the next Friday, and has title `Отправить заявление`

#### Scenario: Russian words inactive
- **WHEN** only English is active and the user enters `Купить молоко завтра`
- **THEN** no attribute is parsed and the title is `Купить молоко завтра`

#### Scenario: Same Russian result in Go
- **WHEN** the shared vectors' Russian rows run through the server's quick-add parser
- **THEN** every row produces the same title, due, recurrence and reminder as the web parser

#### Scenario: Section token in every language
- **WHEN** German is active and the user enters `Rechnung ablegen /Backlog` and a project has a Backlog section
- **THEN** the title is `Rechnung ablegen`, the project and section are set, and the token behaves exactly as with English active

### Requirement: Live preview chips
While the user types, the client SHALL show each recognised attribute (due, project, section, label, priority, estimate, recurrence, reminder) and the title as it will be saved, and SHALL tint each recognised span inside the field itself in that attribute's soft colour, aligned with the typed text, so the preview explains and the field shows where. A section token SHALL show one section chip reading the section's name and its project's name, such as "Backlog · Home"; dismissing it SHALL keep the token as text, and the section tint SHALL colour the token. The preview and the tints SHALL update on every keystroke and be announced without stealing focus; the tints SHALL be decorative, so assistive technology reads the field's text and the preview only. A dismissed token SHALL lose its tint. Under the high-contrast presentation the tint SHALL be a one-pixel underline in the attribute's colour. A link to the quick add guide SHALL appear beside the chips during the first three uses on a device and in the input's tooltip afterwards; no shortcut badge SHALL be printed unless shortcut hints are on. The same field, parsing and tints SHALL be used by every quick add: the list's line, the phone's sheet, the capture screen and the command bar's Add mode. The preview SHALL take the form of its place: one dismissible chip per attribute under the list's line, the capture screen and the title editors; one field row per attribute in the command bar's Add mode (`command-palette` "Add mode"); and one neutral dismissible chip per attribute in the phone's sheet ("Quick add tools on a phone"). Every form SHALL offer the same dismissal and SHALL produce the same task for the same line.

#### Scenario: Chips appear as tokens are typed
- **WHEN** the user has typed `Buy milk tomorrow p2`
- **THEN** a due chip reading tomorrow's date and a priority chip reading `P2` are shown, the title preview reads `Buy milk`, and in the field `tomorrow` carries the due tint and `p2` the priority tint

#### Scenario: Chips disappear when text changes
- **WHEN** the user deletes `p2` from the line
- **THEN** the priority chip and its tint disappear and the task would be created with priority 4

#### Scenario: Guide link fades out
- **WHEN** the user has added four tasks on this device
- **THEN** the guide link is no longer shown beside the chips and is available from the input's tooltip and the Help action

#### Scenario: Recurrence and reminder chips
- **WHEN** today is Friday 2026-10-09 and the user has typed `Water plants every Monday remind me at 8`
- **THEN** a recurrence chip reads `every monday · Mon 12 Oct`, a reminder chip reads `1 hour before`, and the title preview reads `Water plants`

#### Scenario: Dismissing the recurrence chip keeps the text
- **WHEN** the user dismisses the recurrence chip, or presses Backspace twice with the caret at the end of `Water plants every Monday`
- **THEN** the title is `Water plants every Monday`, no rule is set, the chip does not reappear while that text is unchanged, and `every Monday` carries no tint

#### Scenario: Quoted phrase is not a reminder
- **WHEN** the user enters `Read "remind me at 9" essay`
- **THEN** no reminder is created, the quoted span carries no tint, and the title is `Read remind me at 9 essay`

#### Scenario: Screen reader
- **WHEN** a screen reader user types `Call Ana friday`
- **THEN** the field reads back `Call Ana friday`, the due chip is announced, and nothing is announced for the tint

#### Scenario: High contrast
- **WHEN** the high-contrast presentation is on and the user types `Pay rent p1`
- **THEN** `p1` is underlined in the priority colour instead of tinted

#### Scenario: Same line, same task in every form
- **WHEN** the user enters `Pay rent friday p1 +15m` once in Today's quick-add line, once in the command bar's Add mode opened from Today and once in the phone's sheet in Today
- **THEN** the three tasks have the same title, due date, priority and estimate

#### Scenario: One section chip
- **WHEN** the user types `File the receipts /Backlog` in the Inbox and the unique Backlog is in Home
- **THEN** one section chip reads "Backlog · Home", the title preview reads `File the receipts`, and `/Backlog` carries the section tint

#### Scenario: Dismiss the section chip
- **WHEN** the user dismisses the section chip of that line
- **THEN** the chip disappears, `/Backlog` stays in the title, and no section is written

### Requirement: Deterministic and offline parsing
Parsing SHALL be a pure function of the line, the reference date and time, the active languages, the project list, the section list and the current project (when the field has one), with no network access or randomness, so every device gets the same result. The task, its section and project, its rule and its reminders SHALL be written as one local operation set, visible at once, synced when online and converging per field like any edit; a relative reminder in it SHALL carry the firing time computed from the due date in the same set.

#### Scenario: Offline capture
- **WHEN** the device is offline and the user enters `Water plants tomorrow #home`
- **THEN** the task is created locally with the parsed date and project, and uploads when the device reconnects

#### Scenario: Same result on every device
- **WHEN** the same line is parsed on two devices with the same local date, time, languages, projects, sections and current project
- **THEN** both produce identical title, due, project, section, labels, priority, estimate, rule and reminder offsets

#### Scenario: Offline capture with a rule and a reminder
- **WHEN** the device is offline and the user enters `Water plants every Monday remind me at 8`
- **THEN** the task, its rule, its due date and its reminder appear at once, survive a reload, and all upload in the next successful sync, never the task without the reminder

#### Scenario: Reminder of a recurring task carries over
- **WHEN** the task created from `Water plants every Monday remind me at 8` is completed on a device, and another device syncs
- **THEN** both show the next Monday's occurrence with the reminder firing at 08:00 that day

#### Scenario: Offline section capture
- **WHEN** the device is offline and the user enters `File the receipts /Backlog` in the project "Home"
- **THEN** the task is created locally in "Home" and "Backlog" at once and uploads with both fields when the device reconnects

### Requirement: Token suggestions
In every field that parses (quick add, the task panel's title, the inline title editor), typing `#` at the start of a word SHALL open a list of projects, typing `@` at the start of a word SHALL open a list of labels, and typing `/` at the start of a word SHALL open a list of sections, under the field, filtered by the text typed after the symbol and matching any word of the name regardless of case, accents and spaces. Nested projects SHALL show their path, and a section's project name SHALL be its secondary text. Arrow keys SHALL move through the list, Enter or Tab SHALL pick the highlighted entry, Esc SHALL close the list and keep the text, and a pointer SHALL be able to pick. Picking SHALL replace the typed token with one that resolves to exactly that item and SHALL show its chip at once. When no item has exactly the typed name, the list SHALL end with an entry to create a project or a label with that name. The create entry SHALL be highlighted only when the user moves to it, with ↓ from the entry before it or with a pointer: ↑ from the first entry SHALL wrap to the last project or label, typing that changes the list SHALL highlight its first entry again, and a list that holds only the create entry SHALL have nothing highlighted, so that Enter adds the task with the token left in the title and Tab leaves the list to the field. A project created this way SHALL be a top-level personal project created through the op log, available offline and converging like any project creation. The section list SHALL offer the live sections of the project the field is in or of the line's resolved `#Project`; when neither is known it SHALL offer only sections whose name is unique in the current workspace, so a picked token resolves. Only sections whose project is among the projects the field has (the current workspace) SHALL be listed. The current project's sections SHALL rank first, then exact, name-prefix and word matches. Picking a section SHALL insert a bare `/Section` that resolves to exactly that section. No section create entry SHALL be offered in this change. Inside double quotes no list SHALL open.

#### Scenario: Pick a project with spaces
- **WHEN** a project "Home renovation" exists and the user types `Paint the hall #ren` in quick add and presses Enter on the highlighted "Home renovation"
- **THEN** the line reads `Paint the hall #HomeRenovation `, a project chip reads "Home renovation", and adding the task puts it in that project

#### Scenario: Labels list
- **WHEN** labels "errand" and "deep-work" exist and the user types `@d`
- **THEN** a list shows "deep-work" highlighted and "Create label “d”" last

#### Scenario: Create a project offline
- **WHEN** the device is offline, no project "Garden" exists, and the user types `#Garden` and picks "Create project “Garden”"
- **THEN** a top-level project "Garden" exists at once, the chip reads "Garden", and both the project and the task sync when the device is back online

#### Scenario: Same names under different parents
- **WHEN** projects "Work › Docs" and "Home › Docs" exist and the user picks "Home › Docs"
- **THEN** the token inserted resolves to "Home › Docs" and the chip reads "Home › Docs"

#### Scenario: Esc keeps the text
- **WHEN** the project list is open after `#ho` and the user presses Esc
- **THEN** the list closes, `#ho` stays in the line, and quick add is not closed

#### Scenario: Up from the first entry does not reach Create
- **WHEN** a project "ToDo" exists and the user types `Plan week #to` in quick add, presses ↑ and then Enter
- **THEN** "ToDo" stays highlighted, the line reads `Plan week #ToDo `, and no project is created

#### Scenario: Narrowing the list
- **WHEN** projects "Tax", "Tea" and "Tennis" exist, the user types `#t`, presses ↓ twice to "Tennis" and then types `e`
- **THEN** the list shows "Tea", "Tennis" and "Create project “te”", and "Tea" is highlighted

#### Scenario: Only Create on offer
- **WHEN** no project matches "gardn" and the user types `Rake leaves #gardn` in quick add and presses Enter
- **THEN** nothing in the list is highlighted, the task is added with the title `Rake leaves #gardn`, and no project is created

#### Scenario: Create chosen deliberately
- **WHEN** the list shows "ToDo" and "Create project “to”" and the user presses ↓ and then Enter
- **THEN** a top-level project "to" is created as in "Create a project offline"

#### Scenario: Sections list
- **WHEN** the current project has "Backlog" and "Doing", another project has "Backlog", and the user types `/`
- **THEN** the current project's sections come first, each section shows its project name, and the other project's "Backlog" is listed with its own project name

#### Scenario: Pick a section
- **WHEN** the project "Home" has "Backlog" and the user types `/Bac` in Home's quick add and picks "Backlog"
- **THEN** the line reads `/Backlog`, its chip reads "Backlog · Home", and adding saves the task in Home's Backlog

#### Scenario: No project, only unique names
- **WHEN** "Backlog" is in two projects and the user opens `/` in the Inbox
- **THEN** neither Backlog is offered, because a bare token could not resolve to one of them

#### Scenario: No Create section
- **WHEN** the user types `/Garden` and no section "Garden" exists
- **THEN** no "Create section" entry is offered

### Requirement: Unmatched tokens are explained
When the caret leaves a `#token` that resolves to no project, the preview SHALL show a muted chip that says no project matches, or how many projects match when the token is ambiguous, and that the text stays in the title. Activating that chip SHALL open the project list for the token. An `@token` with no matching label SHALL show its chip as a new label. A `/token` that resolves to no section SHALL show the same kind of muted chip for sections, saying no section matches or how many do, and activating it SHALL open the section list. A token whose text after `/` contains `/`, and a lone `/`, SHALL stay silently in the title, so ordinary paths are not section names. Quoted text and a dismissed token SHALL show no chip.

#### Scenario: Unknown project
- **WHEN** no project starts with "gardn" and the user types `Rake leaves #gardn ` in quick add
- **THEN** a muted chip reads "No project “gardn” · stays in the title", and the task would be saved with the title `Rake leaves #gardn`

#### Scenario: Ambiguous prefix
- **WHEN** projects "Home" and "Homework" exist and the user types `Fix sink #hom `
- **THEN** a muted chip reads "2 projects match “hom”", and activating it opens the list with both

#### Scenario: New label
- **WHEN** no label "urgent" exists and the user types `@urgent `
- **THEN** the label chip reads "New label “urgent”"

#### Scenario: Unknown section
- **WHEN** the project "Home" has no section starting with "gardn" and the user types `Rake leaves /gardn ` in Home's quick add
- **THEN** a muted chip reads "No section “gardn” · stays in the title"

#### Scenario: Ambiguous section
- **WHEN** the Inbox line `File /done ` is typed and "Done" exists in two projects with no current project
- **THEN** a muted chip reads "2 sections match “done”", and activating it opens both

#### Scenario: A path or lone slash is not explained
- **WHEN** the user types `Open /usr/local/bin ` or `Plan Q3 / Q4 `
- **THEN** the text stays in the title with no section chip

### Requirement: Parsing while editing a title
The task panel's title field and the inline title editor SHALL parse the text the user types during the current edit with the same grammar, chips, dismissal and quoting as quick add. Text that was in the title when the edit began SHALL never be parsed. On commit, every recognised attribute SHALL be applied to the task (due, deadline, start, evening, priority, estimate, recurrence, reminders and project overwrite and section overwrite; labels are added to the task's labels) and its token SHALL be removed from the title, as one undoable change that applies locally at once and converges per field like any edit. A time typed alone (no date phrase, no time that fixes its own date such as `in 2 hours`, no recurrence and no deadline of today) SHALL keep the date the task already has, as the viewer sees it, when that date is after the viewer's logical today and not after a deadline typed in the same edit, and set only its time; the due keeps the task's time zone when it has one, and the due chip SHALL show that date before the commit. A task due on the logical today or earlier, after a deadline typed in the same edit, or with no due date, SHALL get the date quick add gives the same line: the logical today, or the first later day on which the time is still ahead, counted with the viewer's day start. A date, a day word, a relative time or a recurrence typed in the edit SHALL set the date as in quick add. A repeating task SHALL keep its current occurrence's date and its rule. A section token SHALL move the task into its section, placing it last in that section like the task panel's Section picker; a move across sharing scopes SHALL follow the existing copy path a project token takes. A section token on a task with a parent SHALL stay in the title, because a subtask follows its parent task's section. A recurring task's section change SHALL carry to its open records under the panel's existing series scope, as every carried field does. Fields of tasks the user cannot edit SHALL not parse.

#### Scenario: Add a date and a priority while editing
- **WHEN** a task is titled "Call the bank" and the user appends ` tomorrow p1` in the panel title and presses Enter
- **THEN** the title is "Call the bank", the task is due tomorrow with priority 1, and the toast offers Undo for the whole change

#### Scenario: Old text is not re-read
- **WHEN** a task titled "Review may report" (saved with the date dismissed) is edited by appending ` draft`
- **THEN** no date chip appears, and the title becomes "Review may report draft" with no due date set

#### Scenario: Labels are added, not replaced
- **WHEN** a task has the label "errand" and the user types ` @deep-work` into its title and commits
- **THEN** the task has both labels, "errand" and "deep-work"

#### Scenario: Move with a project token
- **WHEN** a task in the Inbox is edited inline by typing ` #Work` and committed
- **THEN** the task moves to the project "Work" and the title no longer contains `#Work`

#### Scenario: Offline edit
- **WHEN** the device is offline and the user appends ` friday` to a title and commits
- **THEN** the due date and the new title apply at once and sync when online, converging with other devices' edits per field

#### Scenario: Viewer
- **WHEN** a viewer of a shared project focuses a task title
- **THEN** the title is not editable and nothing is parsed

#### Scenario: A time alone keeps the date
- **WHEN** a task titled "Call Anna" is due Friday 2026-10-16, it is 10:00 on 2026-10-09, and the user appends ` at 9` and commits
- **THEN** the title is "Call Anna" and the task is due `{date: "2026-10-16", time: "09:00"}`, not today or tomorrow, and the due chip read Friday before the commit

#### Scenario: A task due today or overdue
- **WHEN** it is 10:00 on 2026-10-09 and a task due 2026-10-09, or overdue since 2026-10-01, is edited by appending ` at 9`
- **THEN** the task is due `{date: "2026-10-10", time: "09:00"}`, the next 09:00 still ahead, never a time already past

#### Scenario: The logical day
- **WHEN** the day start is 04:00, it is 00:30 on Saturday 2026-10-10 so the logical today is Friday 2026-10-09, and a task due 2026-10-09 is edited by appending ` at 2am`
- **THEN** the task is due `{date: "2026-10-10", time: "02:00"}`, still ahead

#### Scenario: A date after a deadline typed in the same edit
- **WHEN** it is 10:00 on Friday 2026-10-09 and a task due Monday 2026-10-19 is edited by appending ` 9am deadline friday`
- **THEN** the deadline is 2026-10-16 and the task is due `{date: "2026-10-10", time: "09:00"}`, the quick-add day, because its Monday is after the deadline

#### Scenario: A date before a deadline typed in the same edit
- **WHEN** a task due Wednesday 2026-10-14 is edited by appending ` 9am deadline friday` on 2026-10-09
- **THEN** the deadline is 2026-10-16 and the task is due `{date: "2026-10-14", time: "09:00"}`

#### Scenario: A zoned due
- **WHEN** a task is due 23:30 on 2026-10-16 in America/New_York, the viewer is in UTC (03:30 on the 17th), and the user appends ` at 9`
- **THEN** the task is due `{date: "2026-10-17", time: "05:00", tz: "America/New_York"}`, 09:00 on the 17th for the viewer

#### Scenario: A day word still moves the date
- **WHEN** the same task is edited by appending ` tomorrow at 9`
- **THEN** the task is due `{date: "2026-10-10", time: "09:00"}`

#### Scenario: A task without a date
- **WHEN** a task with no due date, or with a deadline and no due date, is edited by appending ` at 9` at 10:00 on 2026-10-09
- **THEN** the task is due `{date: "2026-10-10", time: "09:00"}`, as quick add reads the same line

#### Scenario: A repeating task
- **WHEN** a task repeating `every week` with its occurrence on 2030-01-07 is edited by appending ` at 7`
- **THEN** the task is due `{date: "2030-01-07", time: "07:00"}` and still repeats `every week`

#### Scenario: Move with a section token
- **WHEN** a task in project "Home" is edited by appending ` /Backlog` and committed
- **THEN** the task is in "Home"'s "Backlog" section, last in that section, the title no longer contains `/Backlog`, and the toast offers Undo for the whole change

#### Scenario: A project token and a section
- **WHEN** a task in "Home" is edited by appending ` #Work /Backlog` and committed
- **THEN** the task moves to "Work"'s "Backlog" section and the title no longer contains either token

#### Scenario: A subtask keeps the token
- **WHEN** a subtask's title is edited by appending ` /Backlog` and committed
- **THEN** the title keeps `/Backlog`, no section is written, and the subtask stays under its parent

#### Scenario: A recurring task carries its section
- **WHEN** a recurring task's title edit sets `/Backlog` and is committed
- **THEN** the series and every open record still holding its previous section move to "Backlog" in one undoable step

### Requirement: Section tokens
The quick-add line SHALL recognise `/Section`, where the text after `/` is a section name. A token whose text after `/` contains `/`, and a lone `/`, SHALL stay in the title, so ordinary paths and fractions are not section names. Section matching SHALL ignore case, accents, spaces, `-` and `_`, SHALL prefer an exact name and then a unique prefix, and SHALL consider only live sections whose project is among the live projects the field or parser context offers (the current workspace), so a section of another workspace or an unsynced project never matches. A section whose project is archived, deleted or not yet received SHALL not match, and neither SHALL a deleted section. Duplicate exact section names inside one project SHALL resolve deterministically by section position, then creation time, then id.

The line's project SHALL be fixed by the first resolving `#Project` token. A `/Section` SHALL resolve after the whole line is read: within the fixed project if there is one, else within the field's current project (a project view, a section's add row, or the task being edited), else within the current workspace only when exactly one live section matches. A section that resolves when no project was fixed SHALL fix the project to its section's project. A section token SHALL NOT fall back to another project when a line or field project is known. A failed token SHALL stay in the title. A later resolving project token MAY scope an earlier section, so `/Backlog #Work` and `#Work /Backlog` give the same task when Work has Backlog. Only one section SHALL be set per line; every other section token stays in the title.

A section token SHALL set both `section_id` and the section's `project_id` in the created task or committed edit, in one local operation batch where the task stays in its sharing scope (a cross-scope edit follows the existing copy path), and SHALL work offline and converge per field like every edit. A deleted section or a section of another project SHALL display as "No section" without another write, as `sections-and-boards` already specifies. The preview SHALL show one section chip reading the section's name and its project's name, such as "Backlog · Home"; dismissing it SHALL keep the token as text. A section token on a reusable list SHALL keep the list's reuse, and a reopened item takes the typed section as `reusable-lists` specifies. A section token on a subtask SHALL stay in the title, because subtasks follow their parent's section. A section name containing `/` SHALL not be addressable by a token; the task panel remains the way to assign it.

#### Scenario: A section in the current project
- **WHEN** the user types `File the receipts /Backlog` in project "Home"'s quick add and Home has a Backlog section
- **THEN** the task is created in Home and Backlog, with the title `File the receipts`, visible in Backlog at once

#### Scenario: No jump to another project
- **WHEN** project "A" is open, it has no Backlog, and project "B" has one, and the user types `File the receipts /Backlog`
- **THEN** `/Backlog` stays in the title and a chip explains that A has no such section; the task stays in A

#### Scenario: A unique section with no project
- **WHEN** the Inbox quick add has `File the receipts /Backlog` and exactly one live section in the workspace is named Backlog
- **THEN** the task goes to that section's project and Backlog, and the preview shows one chip "Backlog · Home"

#### Scenario: A project token scopes the section in either order
- **WHEN** the user types either `File /Backlog #Work` or `File #Work /Backlog` and Work has Backlog
- **THEN** both lines create the task in Work's Backlog

#### Scenario: Ambiguous prefix is not guessed
- **WHEN** project "Home" has "Backlog" and "Backlog archive", and the user types `/Back`
- **THEN** the token stays in the title and the preview says two sections match

#### Scenario: Archived and deleted sections
- **WHEN** a matching section belongs to an archived project or is deleted
- **THEN** it does not match and the token stays in the title

#### Scenario: Duplicate names are deterministic
- **WHEN** one project has two live sections with exactly the same name and a token names it
- **THEN** the first by position, then creation time, then id is chosen on every device

#### Scenario: One chip names the project
- **WHEN** the user types `File /Backlog` in the Inbox and the unique Backlog is in Home
- **THEN** the preview shows one section chip "Backlog · Home", and dismissing it keeps `/Backlog` as text

#### Scenario: A path or lone slash stays text
- **WHEN** the user types `Open /usr/local/bin` or `Plan Q3 / Q4`
- **THEN** the text stays in the title, no section chip is shown and no section is written

#### Scenario: Quoted and dismissed
- **WHEN** the user quotes `"/Backlog"` or dismisses its chip
- **THEN** the text stays in the title and no section is written

#### Scenario: Offline and convergent
- **WHEN** a device is offline and creates a task in a section while another device moves the same task
- **THEN** the task and its section/project apply at once and converge per field after sync, with the newer section winning

#### Scenario: Subtask
- **WHEN** a subtask's title or an `o`-after-a-subtask add contains `/Backlog`
- **THEN** the token stays in the title and no section is written

#### Scenario: A section with a slash in its name
- **WHEN** a section is named "A/B"
- **THEN** the token picker does not offer it and no token resolves to it; the task panel can still assign it

#### Scenario: No section data
- **WHEN** a caller supplies no sections (for example the Obsidian capture)
- **THEN** `/Section` stays in the title and nothing is written
