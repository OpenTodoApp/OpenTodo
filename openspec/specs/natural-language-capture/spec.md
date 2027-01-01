# natural-language-capture Specification

## Purpose
Defines how a single quick-add line is parsed into task attributes: the token grammar, date and time resolution, multi-language vocabulary, the live preview, how the user overrides the parser, and the guarantee that parsing is deterministic and works offline.

## Requirements

### Requirement: Attribute tokens
The quick-add line SHALL recognise `#<name>` as a project reference, `@<name>` as a label, `p1`–`p4` as a priority (1 highest, 4 lowest), `+<duration>` (`+30m`, `+2h`, `+1h30`) as a duration estimate in minutes, and `<spent>/<estimate>` (`30m/2h`, `1h/1h30`, `45min/2h`) as time already spent and an estimate, where both parts carry a unit. A `#` token SHALL match a non-archived, non-deleted project by case-insensitive name, exact match first and unique prefix second; a token that matches no project SHALL stay in the title unchanged. Recognised tokens SHALL be removed from the title and surrounding whitespace collapsed. Time spent SHALL become one closed time entry ending at creation, written in the same batch as the task.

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

### Requirement: Date and time phrases
The parser SHALL recognise relative day words, weekday names with an optional "next", "in N days/weeks/months", "next week/month", month-and-day and numeric dates, and 12-hour or 24-hour times optionally preceded by "at". Dates SHALL resolve against the viewer's local date, always to today or later, and a time without a date SHALL mean today, or tomorrow when it is already past today (see "A time already past today means tomorrow"). The result SHALL be stored as the floating `{date: "YYYY-MM-DD", time?: "HH:MM"}` due value.

#### Scenario: Next weekday with time
- **WHEN** today is Friday 2026-10-09 and the user enters `Dentist next Wed at 3pm`
- **THEN** the task is due `{date: "2026-10-14", time: "15:00"}` and its title is `Dentist`

#### Scenario: Time only
- **WHEN** the user enters `Call back 16:30` with no date phrase before 16:30
- **THEN** the task is due today at `16:30`

#### Scenario: Date in the past rolls forward
- **WHEN** today is 2026-10-09 and the user enters `Renew passport 3 Feb`
- **THEN** the task is due `2027-02-03`

### Requirement: Multi-language vocabulary
Date, time, recurrence and reminder vocabulary SHALL be bundled for English, German, French, Italian, Spanish, Portuguese, Dutch, Turkish, Polish and Russian, available with no network. A community language (OpenSpec `localization` "Community languages") MAY have no vocabulary. The active set SHALL be the interface language (OpenSpec `localization`) when not `system`, then the browser's bundled preferred languages, with English always active, overridable in Settings on the device. Attribute tokens (`#`, `@`, `p1`–`p4`, `+`) SHALL be language-independent. The stored rule SHALL always be the canonical English form.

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

### Requirement: Live preview chips
While the user types, the client SHALL show each recognised attribute (due, project, label, priority, estimate, recurrence, reminder) and the title as it will be saved (under the list's line only when the line has no title left, since the field shows it), and SHALL tint each recognised span inside the field itself in that attribute's soft colour, aligned with the typed text, so the preview explains and the field shows where. The preview and the tints SHALL update on every keystroke and be announced without stealing focus; the tints SHALL be decorative, so assistive technology reads the field's text and the preview only. A dismissed token SHALL lose its tint. Under the high-contrast presentation the tint SHALL be a one-pixel underline in the attribute's colour. A link to the quick add guide SHALL appear beside the chips during the first three uses on a device and in the input's tooltip afterwards; no shortcut badge SHALL be printed unless shortcut hints are on. The same field, parsing and tints SHALL be used by every quick add: the list's line, the phone's sheet, the capture screen and the command bar's Add mode. The preview SHALL take the form of its place: one dismissible chip per attribute under the list's line, the capture screen and the title editors; one field row per attribute in the command bar's Add mode (`command-palette` "Add mode"); and one neutral dismissible chip per attribute in the phone's sheet ("Quick add tools on a phone"). Every form SHALL offer the same dismissal and SHALL produce the same task for the same line.

#### Scenario: Chips appear as tokens are typed
- **WHEN** the user has typed `Buy milk tomorrow p2`
- **THEN** a due chip reading tomorrow's date and a priority chip reading `P2` are shown, the task will be saved as `Buy milk`, and in the field `tomorrow` carries the due tint and `p2` the priority tint

#### Scenario: Chips disappear when text changes
- **WHEN** the user deletes `p2` from the line
- **THEN** the priority chip and its tint disappear and the task would be created with priority 4

#### Scenario: Guide link fades out
- **WHEN** the user has added four tasks on this device
- **THEN** the guide link is no longer shown beside the chips and is available from the input's tooltip and the Help action

#### Scenario: Recurrence and reminder chips
- **WHEN** today is Friday 2026-10-09 and the user has typed `Water plants every Monday remind me at 8`
- **THEN** a recurrence chip reads `every monday · Mon 12 Oct`, a reminder chip reads `1 hour before`, and the task will be saved as `Water plants`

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

### Requirement: Dismiss and escape parsed tokens
The user SHALL be able to reject an interpretation: activating a chip's dismiss control, or pressing Backspace when the caret is at the end of the line and the last chip is highlighted, SHALL keep that text literally in the title and SHALL suppress re-parsing of that span until the span's text changes. While the caret directly follows an attribute token (`#project`, `@label`, `p1`–`p4`, `+duration`, `spent/estimate`, `~energy`) or a link (`https://…`) with no whitespace after it, the token is being typed: Backspace SHALL delete a character and SHALL neither highlight nor dismiss its chip. Text inside double quotes SHALL never be parsed. The quotes SHALL be removed from the saved title when they keep something from being read, and SHALL stay in it as ordinary characters when the words inside would not be read as anything (#4069).

#### Scenario: Dismiss a false positive
- **WHEN** the user types `Review "may" report`, or types `Review may report` and dismisses the due chip for May
- **THEN** the title is `Review may report` and the task has no due date

#### Scenario: Dismissal survives further typing
- **WHEN** the user dismissed the due chip for `may` and keeps typing `... with Ana`
- **THEN** no due chip reappears for `may`

#### Scenario: Keyboard dismissal
- **WHEN** the caret is at the end of the line, after a phrase or a space, and the user presses Backspace twice
- **THEN** the first press highlights the last chip and the second press dismisses it, leaving the text unchanged

#### Scenario: Backspace while typing a token
- **WHEN** a label "errand" exists, the user types `Buy milk @err` with the caret at the end and presses Backspace
- **THEN** the line reads `Buy milk @er` and no chip is highlighted; the same holds after `#Home`, `+30m`, `p1` and `Read https://example.com/pa`

#### Scenario: A finished token is dismissed as before
- **WHEN** the user types `Buy milk @errand ` (with the space) and presses Backspace twice
- **THEN** the first press highlights the label chip and the second dismisses it, leaving the text unchanged

#### Scenario: Quotes that protect nothing stay in the title
- **WHEN** the user types `Fix the "Save" button`
- **THEN** the title is `Fix the "Save" button`, quotes included

#### Scenario: Only the protecting quotes are removed
- **WHEN** the user types `Watch "Next Friday" and "Dune" tomorrow`
- **THEN** the due date is tomorrow and the title is `Watch Next Friday and "Dune"`

### Requirement: Deterministic and offline parsing
Parsing SHALL be a pure function of the line, the reference date and time, the active languages and the project list, with no network access or randomness, so every device gets the same result. The task, its rule and its reminders SHALL be written as one local operation set, visible at once, synced when online and converging per field like any edit; a relative reminder in it SHALL carry the firing time computed from the due date in the same set.

#### Scenario: Offline capture
- **WHEN** the device is offline and the user enters `Water plants tomorrow #home`
- **THEN** the task is created locally with the parsed date and project, and uploads when the device reconnects

#### Scenario: Same result on every device
- **WHEN** the same line is parsed on two devices with the same local date, time, languages and projects
- **THEN** both produce identical title, due, project, labels, priority, estimate, rule and reminder offsets

#### Scenario: Offline capture with a rule and a reminder
- **WHEN** the device is offline and the user enters `Water plants every Monday remind me at 8`
- **THEN** the task, its rule, its due date and its reminder appear at once, survive a reload, and all upload in the next successful sync, never the task without the reminder

#### Scenario: Reminder of a recurring task carries over
- **WHEN** the task created from `Water plants every Monday remind me at 8` is completed on a device, and another device syncs
- **THEN** both show the next Monday's occurrence with the reminder firing at 08:00 that day

### Requirement: Per-device parsing toggle
Settings SHALL offer a switch that turns natural-language parsing off for the current device. With parsing off, quick add SHALL behave as a plain title field, the task panel's title and the inline title editor SHALL save the typed text as the title, and none of them SHALL show chips or token suggestions. The setting SHALL be stored only on the device and SHALL not sync.

#### Scenario: Parsing off
- **WHEN** parsing is switched off and the user enters `Buy milk tomorrow p2`
- **THEN** a task titled `Buy milk tomorrow p2` is created with priority 4 and the view's default due date

#### Scenario: Parsing off while editing
- **WHEN** parsing is switched off and the user appends ` tomorrow` to a task's title in the panel
- **THEN** the title ends with "tomorrow" and the due date is unchanged

### Requirement: Deadline phrases
The parser SHALL recognise the word `deadline`, or its bundled equivalent in each active language, directly before a date phrase, and SHALL set the task's deadline to that date instead of its due date. The date SHALL resolve by the existing rules (today or later), a time after it SHALL stay in the title, and the deadline SHALL get its own chip. The parser SHALL also recognise a `by` word (English `by`, German `bis`, Italian `entro`, Portuguese `até`) directly before a date phrase that has no time after it, and SHALL set the deadline the same way. A `by` word before a time, or before a date followed by a time, SHALL set the due date and time and be removed with them. `on` and `due` (and French `pour`, Spanish `para`) SHALL keep setting the due date. A rule's end date (`bis Juni` in `jeden Montag bis Juni`) SHALL stay part of the rule. Only the first deadline phrase in a line SHALL count. The web parser and the CLI's parser SHALL give the same result for every shared vector.

#### Scenario: Deadline only
- **WHEN** today is Wednesday 2026-10-14 and the user enters `Send report deadline friday`
- **THEN** the task is titled `Send report`, has no due date and the deadline `2026-10-16`, and a deadline chip is shown

#### Scenario: Plan and deadline
- **WHEN** the user enters `Send report tomorrow deadline friday` on 2026-10-14
- **THEN** the task is due `2026-10-15` with the deadline `2026-10-16`

#### Scenario: German phrase
- **WHEN** German is active and the user enters `Bericht Frist 3. November`
- **THEN** the task is titled `Bericht` with the deadline `2026-11-03`

#### Scenario: Dismissed chip
- **WHEN** the user dismisses the deadline chip of `Review deadline policy tomorrow`
- **THEN** the title keeps `deadline policy` and the task is due tomorrow with no deadline

#### Scenario: By sets the deadline
- **WHEN** today is 2026-10-09 and the user enters `Install winter tires by March 31`
- **THEN** the task is titled `Install winter tires`, has no due date and the deadline `2027-03-31`, and the deadline chip and the palette's Deadline row are shown

#### Scenario: On and due keep the due date
- **WHEN** the user enters `Install winter tires on March 31` or `Install winter tires due March 31` on 2026-10-09
- **THEN** the task is due `2027-03-31` with no deadline

#### Scenario: By before a time
- **WHEN** the user enters `call back by 5pm` on 2026-10-09
- **THEN** the task is titled `call back`, due 2026-10-09 at 17:00, with no deadline

#### Scenario: By before a date with a time
- **WHEN** the user enters `Pay tax by friday 5pm` on Friday 2026-10-09
- **THEN** the task is titled `Pay tax`, due 2026-10-16 at 17:00, with no deadline

#### Scenario: Due date and by deadline
- **WHEN** the user enters `Pay tax tomorrow by friday` on Friday 2026-10-09
- **THEN** the task is due 2026-10-10 with the deadline 2026-10-16, the same as `Pay tax tomorrow deadline friday`

#### Scenario: Rules are unchanged
- **WHEN** the user enters `Water plants every monday`, or with German active `Gießen jeden Montag bis Juni`
- **THEN** the rule is `every monday` (with its end in June for the German line) and the task has no deadline

#### Scenario: By in other languages
- **WHEN** the user enters `Cambiare gomme entro il 31 marzo` (Italian), `Reifen wechseln bis Freitag` (German) or `Trocar pneus até sexta` (Portuguese) on 2026-10-09
- **THEN** each task has the deadline and no due date, while `Rapport pour vendredi` (French) and `Informe para viernes` (Spanish) are due 2026-10-16 with no deadline

#### Scenario: By without a date
- **WHEN** the user enters `Book by Stephen King`
- **THEN** the title is unchanged and the task has no due date and no deadline

### Requirement: Someday and evening phrases
The parser SHALL recognise `someday` and `tonight` / `this evening`, each with its bundled equivalent in every active language. `someday` SHALL park the task (start `someday`, no due date) and SHALL stay in the title when the line also has a date phrase. `tonight` and `this evening` SHALL make the task due today with the evening flag; a time still sets the due time. Each SHALL show a dismissable chip. The Someday view SHALL park a captured task unless the line sets a date.

#### Scenario: Park from quick add
- **WHEN** the user enters `Learn to sail someday @hobby`
- **THEN** the task is titled `Learn to sail`, parked, labelled "hobby", and a Someday chip is shown

#### Scenario: Someday with a date stays literal
- **WHEN** the user enters `Plan someday trip friday`
- **THEN** the task is titled `Plan someday trip`, due Friday and not parked

#### Scenario: Tonight with a time
- **WHEN** the user enters `Call Ana tonight at 8pm` on 2026-10-14
- **THEN** the task is due `{date: "2026-10-14", time: "20:00"}` with the evening flag set and the title `Call Ana`

#### Scenario: Italian evening
- **WHEN** Italian is active and the user enters `Chiama Ana stasera`
- **THEN** the task is due today with the evening flag set and the title `Chiama Ana`

#### Scenario: Someday view context
- **WHEN** the user adds `Read Proust` in the Someday view and `Read Proust tomorrow` in the same view
- **THEN** the first task is parked and the second is due tomorrow and not parked

### Requirement: Recurrence phrases
The parser SHALL recognise a recurrence phrase in the quick-add line and SHALL store it as the canonical English rule of the recurring-tasks grammar. Phrases SHALL cover every pattern of that grammar, including `after completion`, `until <date phrase>` and `for N times`, plus one-word forms (`daily`, `weekly`, `monthly`, `yearly`). After a monthly pattern (an ordinal weekday, a day of the month, `last day`, an ordinal weekday of the month such as `first weekday` or `last weekday`) the parser SHALL also swallow the bundled "of the month" phrase (`of the month`, `im Monat`, `du mois`, `del mese`, `del mes`, `do mês`), which changes nothing in the stored rule. An ordinal SHALL be an ordinal word or a number with an ordinal suffix; a bare number between the "every" word and a weekday SHALL be read as a count, which the grammar cannot express, so the whole phrase SHALL stay in the title and set neither a rule nor a date. The phrase SHALL be removed from the title; a phrase the grammar cannot express SHALL stay in it.

#### Scenario: Weekday rule
- **WHEN** the user enters `Water plants every Monday`
- **THEN** the task's title is `Water plants` and its rule is `every monday`

#### Scenario: Completion-relative rule with an interval
- **WHEN** the user enters `Change filter every 3 days after completion`
- **THEN** the rule is `every 3 days after completion`

#### Scenario: Ordinal weekday with an end date
- **WHEN** today is 2026-10-09 and the user enters `Board meeting every 2nd Tuesday until 31 Dec`
- **THEN** the rule is `every 2nd tuesday until 2026-12-31`

#### Scenario: Ordinal word and "of the month"
- **WHEN** today is Friday 2026-10-09 and the user enters `Board every second Monday` or `Board every 2nd monday of the month`
- **THEN** in both cases the title is `Board`, the rule is `every 2nd monday`, the task is due `2026-10-12`, and the recurrence chip reads `every 2nd monday · Mon 12 Oct`

#### Scenario: "Of the month" in each language
- **WHEN** today is 2026-10-09 and the user enters, with that language active, `jeden zweiten Montag im Monat`, `tous les 2e lundis du mois`, `ogni secondo lunedì del mese`, `cada segundo lunes del mes` or `toda segunda segunda-feira do mês` after a title
- **THEN** the rule is `every 2nd monday` in every case and nothing of the phrase remains in the title

#### Scenario: Last weekday of the month
- **WHEN** today is 2026-10-09 and the user enters `Close books every last friday of the month`
- **THEN** the rule is `every last friday`, the title is `Close books` and the task is due `2026-10-30`

#### Scenario: A count before a weekday is not an ordinal
- **WHEN** the user enters `Board every 2 Mondays`, `Treffen alle 2 Montage`, `Réunion tous les 2 lundis`, `Riunione ogni 2 lunedì`, `Reunión cada 2 lunes` or `Reunião cada 2 segundas-feiras`, with that language active
- **THEN** no rule is set, no due date is set, no chip is shown, and the title is the line as typed

#### Scenario: One-word form
- **WHEN** the user enters `Standup daily at 9:30`
- **THEN** the rule is `every day` and the task is due at `09:30`

#### Scenario: Unsupported phrase stays literal
- **WHEN** the user enters `Check logs every 3 hours`
- **THEN** no rule is set, no recurrence chip is shown and the title is `Check logs every 3 hours`

#### Scenario: Only the first rule counts
- **WHEN** the user enters `Pay rent every month every 1st`
- **THEN** the rule is `every month` and the title is `Pay rent every 1st`

#### Scenario: Ordinal weekday of the month in each language
- **WHEN** today is 2026-10-09 and the user enters, with that language active, `Pay rent every first weekday`, `Miete jeden ersten Werktag`, `Loyer chaque premier jour ouvré`, `Affitto ogni primo giorno feriale`, `Alquiler cada primer día laborable` or `Aluguel todo primeiro dia útil`
- **THEN** the rule is `every 1st weekday`, nothing of the phrase remains in the title and the task is due `2026-11-02`

### Requirement: Recurrence sets the first occurrence
When the line carries a rule and no date phrase, the task's due date SHALL be the rule's first occurrence on or after today, computed locally, and the recurrence chip SHALL show that date. A start phrase directly before or after the recurrence phrase (`starting`, `starting on`, `starting from`, `beginning`, `from`, `as of` followed by a date phrase, and the bundled equivalents such as `ab`, `beginnend am`, `à partir de`, `dès`, `a partir de`, `desde`, `a partire da`, `da`, `começando em`) SHALL be part of the recurrence phrase and SHALL make the due date the rule's first occurrence on or after that date. When the line carries a date phrase of its own, that date SHALL be the due date and the rule applies from it, even when it is not one of the rule's weekdays; a time in the line SHALL be the series' due time. A start word without a recurrence phrase next to it SHALL stay in the title. The rule SHALL be stored in the form a 1.0 client reads when one gives the same dates for that due date (recurring-tasks, Rules a 1.0 client reads). The rule and the due date SHALL be written in the same operation set as the task, so the task works offline and converges like any created task.

#### Scenario: First occurrence from today
- **WHEN** today is Friday 2026-10-09 and the user enters `Water plants every Monday`
- **THEN** the task is due `2026-10-12` and the chip reads the rule with that date

#### Scenario: Typed date anchors the series
- **WHEN** today is 2026-10-09 and the user enters `Invoice every month 3 Nov at 10:00`
- **THEN** the task is due `{date: "2026-11-03", time: "10:00"}` with the rule `every month`

#### Scenario: View default does not override the rule's date
- **WHEN** the user enters `Review every Friday` in the Today view on a Wednesday
- **THEN** the task is due on Friday, not today

#### Scenario: Start phrase after the rule
- **WHEN** today is Wednesday 2026-11-04 and the user enters `take the bins out every other saturday starting today` or `take the bins out every other saturday starting next week`
- **THEN** the title is `take the bins out`, the task is due Saturday 2026-11-07, or 2026-11-14 for the second line, and the rule is `every 2 weeks`, which a 1.0 client reads

#### Scenario: Start phrase before the rule
- **WHEN** today is 2026-11-04 and the user enters `Stretch starting tomorrow every day` or `Gym every monday from November 16`
- **THEN** the titles are `Stretch` and `Gym`, the rules `every day` and `every monday`, and the tasks are due 2026-11-05 and 2026-11-16

#### Scenario: Start phrase in each language
- **WHEN** today is 2026-11-04 and the user enters, with that language active, `Müll rausbringen jeden zweiten Samstag ab heute`, `Sortir les poubelles un samedi sur deux à partir de demain`, `Sacar la basura cada dos sábados a partir de mañana`, `Spazzatura ogni due venerdì a partire da domani` or `Levar o lixo a cada duas sextas a partir de amanhã`
- **THEN** nothing of the start phrase remains in the title, and the task is due on the rule's first weekday on or after that date

#### Scenario: Start word without a rule
- **WHEN** the user enters `Call mom starting tomorrow`, `Leave from Monday` or `Work from home every friday`
- **THEN** the titles are `Call mom starting`, `Leave from` and `Work from home`

### Requirement: Reminder phrases
The parser SHALL recognise reminder phrases introduced by a reminder word (`remind me`, `erinnere mich`, `rappelle-moi`, `ricordamelo`, `recuérdame`, `lembre-me` and documented variants) followed by a due-time phrase (`at due time`, `zur fälligkeit` and documented variants), an offset (`30 min before`, `1 hour after`, `2 days before`) or a moment (a time phrase, optionally with a date phrase). A due-time phrase SHALL become one relative reminder with offset 0, the reminder that fires at the task's due time. A line MAY carry several reminder phrases; each SHALL become one reminder and one chip. A reminder word with none of these bodies SHALL stay in the title, and a due-time phrase without a reminder word SHALL stay in the title too.

#### Scenario: Offset before the due time
- **WHEN** the user enters `Dentist tomorrow at 15:00 remind me 30 min before`
- **THEN** the title is `Dentist`, the task is due tomorrow at `15:00`, and one relative reminder with offset −30 minutes is created

#### Scenario: Two reminders
- **WHEN** the user enters `Flight 3 Nov at 06:00 remind me 1 day before remind me 2 hours before`
- **THEN** two relative reminders are created, with offsets −1440 and −120 minutes, and two chips are shown

#### Scenario: Reminder word alone stays literal
- **WHEN** the user enters `Email Sarah to remind me`
- **THEN** no reminder is created and the title is `Email Sarah to remind me`

#### Scenario: German reminder
- **WHEN** the browser language is `de` and the user enters `Zahnarzt morgen um 15 Uhr erinnere mich 30 Minuten vorher`
- **THEN** the task is due tomorrow at `15:00` with a relative reminder of −30 minutes

#### Scenario: At due time
- **WHEN** the user enters `Call mom today at 19:00 remind me at due time`
- **THEN** the title is `Call mom`, the task is due today at `19:00`, and one relative reminder with offset 0 is created, so it fires at `19:00` and follows the task when it is rescheduled

#### Scenario: At due time without a due date
- **WHEN** the user enters `Prepare slides remind me at due time` in the Inbox
- **THEN** a relative reminder with offset 0 is created with no firing time, the chip reads `at due time · needs a due date`, and the reminder fires at the due time once the task gets one

#### Scenario: Due-time phrase without a reminder word stays literal
- **WHEN** the user enters `Call mom at 19:00 at due time`
- **THEN** no reminder is created and the title is `Call mom at 19:00 at due time`

### Requirement: Reminder moments resolve against the due date
A moment reminder (`remind me at 9`, `remind me tomorrow at 9`) SHALL be resolved after the view's defaults are applied. With a due date, the reminder SHALL be relative: its offset is the whole minutes from the due time (09:00 for a date-only due) to the moment, whose date defaults to the due date. Without one, the reminder SHALL be absolute at that moment in the device's zone, the date defaulting to today, or tomorrow when the moment has passed.

#### Scenario: Moment on a timed task becomes relative
- **WHEN** the user enters `Dentist tomorrow at 15:00 remind me at 9`
- **THEN** one relative reminder with offset −360 minutes is created, so moving the task to another day moves the reminder with it

#### Scenario: Moment on a date-only task
- **WHEN** the user enters `Pay rent 3 Nov remind me at 8`
- **THEN** one relative reminder with offset −60 minutes is created, because a date-only due counts as 09:00

#### Scenario: Moment on an undated task
- **WHEN** it is 10:00 and the user enters `Call mum remind me at 9` in the Inbox
- **THEN** the task has no due date and an absolute reminder is created for tomorrow at 09:00 local time

#### Scenario: Moment with its own date on an undated task
- **WHEN** today is 2026-10-09 and the user enters `Book tickets remind me 20 Oct at 9` in the Inbox
- **THEN** an absolute reminder is created for 2026-10-20 09:00 local time and the task has no due date

#### Scenario: Offset without a due date
- **WHEN** the user enters `Prepare slides remind me 1 day before` in the Inbox
- **THEN** a relative reminder with offset −1440 is created with no firing time, the chip says it needs a due date, and the reminder fires once the task gets one

#### Scenario: View default supplies the due date
- **WHEN** the user enters `Call mum remind me at 9` in the Today view
- **THEN** the task is due today and the reminder is relative, offset 0, because the view's default due is applied before the reminder is resolved

### Requirement: Token suggestions
In every field that parses (quick add, the task panel's title, the inline title editor), typing `#` at the start of a word SHALL open a list of projects, and typing `@` at the start of a word SHALL open a list of labels, under the field, filtered by the text typed after the symbol and matching any word of the name regardless of case, accents and spaces. Nested projects SHALL show their path. Arrow keys SHALL move through the list, Enter or Tab SHALL pick the highlighted entry, Esc SHALL close the list and keep the text, and a pointer SHALL be able to pick. Picking SHALL replace the typed token with one that resolves to exactly that item and SHALL show its chip at once. When no item has exactly the typed name, the list SHALL end with an entry to create a project or a label with that name. The create entry SHALL be highlighted only when the user moves to it, with ↓ from the entry before it or with a pointer: ↑ from the first entry SHALL wrap to the last project or label, typing that changes the list SHALL highlight its first entry again, and a list that holds only the create entry SHALL have nothing highlighted, so that Enter adds the task with the token left in the title and Tab leaves the list to the field. A project created this way SHALL be a top-level personal project created through the op log, available offline and converging like any project creation. Inside double quotes no list SHALL open.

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

### Requirement: Unmatched tokens are explained
When the caret leaves a `#token` that resolves to no project, the preview SHALL show a muted chip that says no project matches, or how many projects match when the token is ambiguous, and that the text stays in the title. Activating that chip SHALL open the project list for the token. An `@token` with no matching label SHALL show its chip as a new label.

#### Scenario: Unknown project
- **WHEN** no project starts with "gardn" and the user types `Rake leaves #gardn ` in quick add
- **THEN** a muted chip reads "No project “gardn” · stays in the title", and the task would be saved with the title `Rake leaves #gardn`

#### Scenario: Ambiguous prefix
- **WHEN** projects "Home" and "Homework" exist and the user types `Fix sink #hom `
- **THEN** a muted chip reads "2 projects match “hom”", and activating it opens the list with both

#### Scenario: New label
- **WHEN** no label "urgent" exists and the user types `@urgent `
- **THEN** the label chip reads "New label “urgent”"

### Requirement: Parsing while editing a title
The task panel's title field and the inline title editor SHALL parse the text the user types during the current edit with the same grammar, chips, dismissal and quoting as quick add. Text that was in the title when the edit began SHALL never be parsed. On commit, every recognised attribute SHALL be applied to the task (due, deadline, start, evening, priority, estimate, recurrence, reminders and project overwrite; labels are added to the task's labels) and its token SHALL be removed from the title, as one undoable change that applies locally at once and converges per field like any edit. A time typed alone (no date phrase, no time that fixes its own date such as `in 2 hours`, no recurrence and no deadline of today) SHALL keep the date the task already has, as the viewer sees it, when that date is after the viewer's logical today and not after a deadline typed in the same edit, and set only its time; the due keeps the task's time zone when it has one, and the due chip SHALL show that date before the commit. A task due on the logical today or earlier, after a deadline typed in the same edit, or with no due date, SHALL get the date quick add gives the same line: the logical today, or the first later day on which the time is still ahead, counted with the viewer's day start. A date, a day word, a relative time or a recurrence typed in the edit SHALL set the date as in quick add. A repeating task SHALL keep its current occurrence's date and its rule. Fields of tasks the user cannot edit SHALL not parse.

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

### Requirement: Ordinal weekday phrases
The parser SHALL recognise an ordinal weekday as a one-off date: an optional article, an ordinal (`first`…`fourth`, `last`, or a number from 1 to 4 with an ordinal suffix such as `2nd`, `2.`, `2º`, `2e`), a weekday name, and optionally `of` with a month name (and optional year) or the bundled "of the month" phrase, each in every active language. The phrase SHALL be removed from the title and SHALL combine with a time like any date.

#### Scenario: Second Monday still ahead
- **WHEN** today is Friday 2026-10-09 and the user enters `Dentist second Monday` or `Dentist 2nd monday`
- **THEN** the task is titled `Dentist`, due `2026-10-12`, and the due chip reads that date

#### Scenario: Ordinal weekday with a time
- **WHEN** today is 2026-10-09 and the user enters `Board second Tuesday at 10:00`
- **THEN** the task is due `{date: "2026-10-13", time: "10:00"}` with the title `Board`

#### Scenario: Each language
- **WHEN** today is 2026-10-09 and the user enters, with that language active, `Treffen am zweiten Montag`, `Réunion le deuxième lundi`, `Riunione secondo lunedì`, `Reunión segundo lunes` or `Reunião segunda segunda-feira`
- **THEN** every task is due `2026-10-12` with the title `Treffen`, `Réunion`, `Riunione`, `Reunión` or `Reunião`

#### Scenario: Named month in each language
- **WHEN** today is 2026-10-09 and the user enters `Bericht dritten Freitag im November`, `Rapport le 3e vendredi de novembre`, `Rapporto terzo venerdì di novembre`, `Informe tercer viernes de noviembre` or `Relatório terceira sexta-feira de novembro`
- **THEN** every task is due `2026-11-20`

#### Scenario: Last weekday in each language
- **WHEN** today is 2026-10-09 and the user enters `Abschluss letzten Freitag`, `Clôture dernier vendredi`, `Chiusura ultimo venerdì`, `Cierre último viernes` or `Fecho última sexta`
- **THEN** every task is due `2026-10-30`

#### Scenario: Portuguese weekday alone is not an ordinal
- **WHEN** Portuguese is active, today is 2026-10-09 and the user enters `Reunião quarta`
- **THEN** the task is due Wednesday `2026-10-14`, because `quarta` counts as "fourth" only directly before a weekday name

#### Scenario: Ordinal without a weekday stays literal
- **WHEN** the user enters `Pay the second invoice`
- **THEN** no due date is set and the title is `Pay the second invoice`

### Requirement: Ordinal weekday resolution
Without a month, an ordinal weekday SHALL resolve to that weekday of the current month when it is today or later, else of the next month. With a month, it SHALL resolve to that month's occurrence in the current year when today or later, else in the next year. A fifth occurrence SHALL never be offered.

#### Scenario: First Monday already past rolls to next month
- **WHEN** today is Friday 2026-10-09 and the user enters `Pay rent first Monday`
- **THEN** the task is due `2026-11-02`

#### Scenario: Last Friday of the month
- **WHEN** today is 2026-10-09 and the user enters `Close books last Friday`
- **THEN** the task is titled `Close books` and due `2026-10-30`

#### Scenario: Named month with an article
- **WHEN** today is 2026-10-09 and the user enters `Report the 3rd Friday of November`
- **THEN** the task is titled `Report` and due `2026-11-20`

#### Scenario: Named month already past rolls to next year
- **WHEN** today is 2026-10-09 and the user enters `Audit first Friday of October`
- **THEN** the task is due `2027-10-01`

#### Scenario: One-off "of the month"
- **WHEN** today is 2026-10-09 and the user enters `Bins last Wednesday of the month`
- **THEN** the task is titled `Bins` and due `2026-10-28`

### Requirement: Ordinal weekday chips and storage
An ordinal weekday date SHALL get the ordinary due chip and SHALL be dismissable like any date, keeping its text in the title. Parsing SHALL stay a pure, offline function of the line, the reference date and the active languages; the task SHALL store the resolved date as its due value, so other devices never re-parse the line and converge on it like any due value.

#### Scenario: Dismissed ordinal weekday
- **WHEN** the user types `Review notes from last Friday` and dismisses the due chip
- **THEN** the title is `Review notes from last Friday`, the task has no due date, and the chip does not reappear while that text is unchanged

#### Scenario: Offline capture
- **WHEN** the device is offline and the user enters `Board second Tuesday #work`
- **THEN** the task is created locally with the resolved date and project, survives a reload, and uploads on the next successful sync

### Requirement: Numeric dates follow the date format
Numeric dates SHALL be read in the order of the user's date format (OpenSpec `date-time-preferences`): `day-month` reads day first, `month-day` month first, and `iso` and `system` keep the order of the language the line is parsed in. In a quick-add line, while the order is month first, a day and month joined by a dash without a year (`3-4`) SHALL NOT be a date and SHALL stay in the title, since it is a quantity range there, unless a word that introduces a date comes right before it (the language's "on", "by" and "until" words: `on 3-4`, `by 4-15`, `until 12-31`). With a slash or a year (`3/4`, `3-4-2027`) it SHALL be a date; while the order is day first a dashed day and month SHALL be a date as before; and a field that only takes a date or time (the when-picker's typed field, a reminder phrase) SHALL read a dashed day and month as a date in either order. The order is the first language's when the date format does not set one, so with English first `Verjaardag 3-3` is text. There SHALL be no separate quick-add choice of numeric order; an order stored by an earlier version on a device SHALL be ignored. "next week" and the "next <weekday>" rule SHALL use weeks that start on the user's preferred first day of the week. The date format is a synced preference, so every device reads the same line the same way, offline included.

#### Scenario: Numeric date follows the date format
- **WHEN** the browser language is English (US), the date format is `day-month`, today is 2026-10-09, and the user enters `Pay rent 3/11`
- **THEN** the task is due `2026-11-03`

#### Scenario: A range on a shopping list
- **WHEN** the date format is `month-day`, today is 2026-10-09, and the user enters `Buy 3-4 tomatoes`, then `Pay rent 3/4`
- **THEN** the first task is titled `Buy 3-4 tomatoes` with no due date, and the second is due `2027-03-04`

#### Scenario: After on, by and until
- **WHEN** the date format is `month-day`, today is 2026-10-09, and the user enters `Dentist on 3-4 at 9`, then `File taxes by 4-15`, then `Water plants every day until 12-31`
- **THEN** the first is due `2027-03-04` at 09:00, the second has the deadline `2027-04-15`, and the third repeats every day until `2026-12-31`

#### Scenario: The when-picker reads a dash as a date
- **WHEN** the date format is `month-day`, today is 2026-10-14, and the user types `3-4 3pm` in a task's date field
- **THEN** the field reads 4 March 2027 at 15:00

#### Scenario: A dash day first
- **WHEN** the date format is `day-month`, today is 2026-10-09, and the user enters `Pay rent 3-4`
- **THEN** the task is due `2027-04-03`

#### Scenario: An old device order is ignored
- **WHEN** a device still holds a quick-add numeric order of month-day from an earlier version, the date format is `day-month`, and the user enters `Pay rent 3/11` on 2026-10-09
- **THEN** the task is due `2026-11-03`, and Settings → Capture shows no numeric order choice

#### Scenario: Next week with a Sunday start
- **WHEN** the first day of the week is `sun`, today is Wednesday 2026-10-14, and the user enters `Plan trip next week`
- **THEN** the task is due Sunday `2026-10-18`

### Requirement: Quick add tools on a phone
The phone's quick-add sheet SHALL show, under the line, a row of neutral chips for the attributes the line sets, each with a control that keeps its words as text, followed by a dashed placeholder chip for the project and for the label when the line sets none; and a tool row with buttons for a date, a priority, a label, an estimate and a project, then a Notes tool, and a send button. A tool button or a placeholder chip SHALL start that attribute's token at the end of the line (`#` for a project, `@` for a label, `p` for a priority, `+` for an estimate), keeping the keyboard up and the field focused, and opening the suggestions for `#` and `@`. The date tool SHALL instead open a date picker as a bottom sheet above the keyboard, with the field keeping focus; choosing a day, and optionally a time or no time, SHALL write the date into the line as words the parser reads back as exactly that date ("tomorrow 17:00", "Fri 28 Nov"; the ISO date only where no worded form reads back), so the date chip and the saved task come from parsing exactly as a typed date does, and SHALL replace the line's existing due date rather than add a second; clearing the picker SHALL remove that date from the line. The Notes tool SHALL open the notes field of "A wrapping line and notes in quick add" and move the caret into it with the keyboard up, and SHALL show as pressed while that field is open. The send button SHALL add the task exactly as Enter does. After a task, or a confirmed pasted list, is added from the sheet, the sheet SHALL stay open with its field empty and focused, so the next task can be typed at once, and a polite status SHALL announce that the task was added; the sheet SHALL close only when the user closes it (a tap outside, a drag down, Escape or the system Back). The sheet SHALL add tasks offline through the same local operation as every quick add.

In a list that gives a new task a day (Today its today, Upcoming its tomorrow), the sheet SHALL show that day from the start as a set date chip, worded as the chip of that day typed in the line, with a control that removes it, and its field's hint SHALL be the list's own hint from 768 px ("Add a task for today…", "Add a task for tomorrow…"). A due date or a start the line sets SHALL take the chip's place. Removing the chip, or Clear in the date picker while the chip shows, SHALL add the next task without the list's day and SHALL bring back the hint "Add a task…" and the one-tap dates; the chip SHALL return once that task is added or the sheet is opened again. The set chips and the dashed chips SHALL share one height, 44 px on a touch screen, and differ only in fill and border, so the row does not move when a chip changes kind.

#### Scenario: Today's day in the sheet
- **WHEN** the user opens the sheet in Today and sends `Call Anna`
- **THEN** before sending, the field read "Add a task for today…" and a set date chip read today, with no dashed Today, Tomorrow and Next week chips; the task is due today

#### Scenario: Remove the list's day
- **WHEN** the user opens the sheet in Today, removes the date chip and sends `Call Anna`
- **THEN** "Call Anna" is added with no due date, the dashed date chips showed after the removal, and the sheet shows today's chip again for the next task

#### Scenario: A typed date replaces the list's day
- **WHEN** the user opens the sheet in Today and types `Call Anna tomorrow`
- **THEN** the chip row shows one date chip, reading tomorrow

#### Scenario: Start a project from the tool row
- **WHEN** the user has typed `Buy primer` in the phone's sheet and taps the project tool
- **THEN** the line reads `Buy primer #`, the field keeps focus with the keyboard up, and the project suggestions are open

#### Scenario: Pick a date from the tool row
- **WHEN** the user has typed `Call the plumber` and taps the date tool, then picks tomorrow at 5pm
- **THEN** the line reads `Call the plumber tomorrow 17:00`, the date chip shows tomorrow at 17:00, the field keeps focus with the keyboard up, and sending adds the task due then — the same as if the date had been typed

#### Scenario: The picker replaces an existing date
- **WHEN** the line already reads `Call the plumber tomorrow` and the user opens the date tool and picks next Monday
- **THEN** the line's `tomorrow` is replaced by next Monday's words and no second date is added

#### Scenario: Clear the picked date
- **WHEN** the line reads `Call the plumber tomorrow 17:00` and the user taps Clear in the picker
- **THEN** the line reads `Call the plumber` and no date chip is shown

#### Scenario: No dead date tool
- **WHEN** the user opens the phone's sheet
- **THEN** the tool row offers a date tool that opens the date picker, then the priority, label, estimate and project tools; no tool only moves the caret and opens nothing

#### Scenario: Chips for what is understood
- **WHEN** a project "Home renovation" exists and the user types `Call Mia about the tiles tomorrow 5pm #HomeRenovation`
- **THEN** the chip row shows a date chip reading tomorrow at 17:00 and a project chip "Home renovation", and a dashed "Label" placeholder

#### Scenario: Send offline
- **WHEN** the device is offline and the user taps send with `Water the plants`
- **THEN** the task appears at once in the current view with its defaults and syncs when the connection returns

#### Scenario: Keep adding
- **WHEN** the user opens the sheet in the Inbox, sends `Buy milk`, then types `Buy bread` and presses Enter
- **THEN** both tasks are in the Inbox in that order, the sheet is still open with an empty, focused field, and it closes only on Escape or a tap outside

#### Scenario: Notes from the tool row
- **WHEN** the user types `Read the article` in the sheet, taps the Notes tool, types `https://example.com/article` and taps send
- **THEN** the task "Read the article" is added with those notes, and the keyboard stayed up throughout

### Requirement: Pasting several lines into quick add
When text with at least two non-empty lines is pasted into an empty quick add (or one whose whole text is selected), in any of its presentations (a list's or a section's quick add, the command bar, the phone's add sheet, the share capture screen, a calendar day's add dialog), the paste SHALL NOT be inserted; instead an offer anchored to the field SHALL show the number of tasks, the first five lines as they will be titled and how many more follow, with "Add N tasks" (the default, Enter) and "Paste as one line" (inserts the lines joined by spaces); Escape SHALL close the offer and paste nothing. A paste into a field that already holds unselected text, or of a single line, SHALL behave as before.

Before counting, each line SHALL be trimmed, blank lines SHALL be skipped, one leading list marker (`-`, `*`, `+`, `•`, `‣`, `◦`, a number or letter followed by `.` or `)`, `[ ]`, `[x]`, `- [ ]`, `- [x]`, `☐`, `☑`) SHALL be removed, and runs of whitespace SHALL become one space; a line holding only a marker SHALL be skipped. A checked box SHALL NOT complete the task.

Confirming SHALL create one task per line, in the pasted order. With parsing on, each line SHALL be parsed on its own with the same options as a typed line, and the view's defaults SHALL fill what the line does not set, exactly as if each line had been typed and added; a line whose parse leaves an empty title SHALL keep its cleaned text as the title. All tasks of one paste, with the reminders their lines ask for, SHALL be written as one batch of operations, applied locally first, so the paste works offline, is uploaded together and converges like tasks created one by one; one Undo SHALL remove them all. A paste of more than 100 lines SHALL NOT be split: the offer SHALL say so and offer Import and "Paste as one line". If any line cannot be written (for example, too long to encrypt), no task of the paste SHALL be created and the field SHALL show why.

#### Scenario: Paste a shopping list into the Inbox
- **WHEN** the user pastes "- Milk\n- Eggs\n\n- Bread" into the empty Inbox quick add and presses Enter on the offer
- **THEN** the Inbox gains the tasks "Milk", "Eggs" and "Bread" in that order, and a toast says "3 tasks added" with Undo

#### Scenario: Each line is parsed with the view's defaults
- **WHEN** parsing is on and the user pastes "Call Anna tomorrow 10am\nSend invoice #Work p1" into Today's quick add and confirms
- **THEN** "Call Anna" is due tomorrow at 10:00, and "Send invoice" is due today in project Work with priority 1

#### Scenario: Paste as one line
- **WHEN** the user pastes two lines and chooses "Paste as one line"
- **THEN** the field holds both lines joined by a space and nothing is created until the user adds it

#### Scenario: Escape pastes nothing
- **WHEN** the offer is open and the user presses Escape
- **THEN** the offer closes, the field is still empty and nothing is created

#### Scenario: Field already has text
- **WHEN** the field holds "Buy " with the caret at its end and the user pastes two lines
- **THEN** no offer appears and the paste is inserted into the field as the browser does

#### Scenario: Offline paste
- **WHEN** the device is offline and the user pastes and confirms five lines
- **THEN** the five tasks appear at once, survive a reload, and are uploaded together on the next successful sync

#### Scenario: One Undo
- **WHEN** the user pastes and confirms five lines and then chooses Undo in the toast
- **THEN** all five tasks are removed in one step and none of them reaches other devices as an open task

#### Scenario: Too many lines
- **WHEN** the user pastes 150 lines
- **THEN** the offer says that more than 100 lines cannot be added at once, offers Import and "Paste as one line", and creates nothing

#### Scenario: Encrypted account with a line too long
- **WHEN** an encrypted account pastes three lines and one is longer than an encrypted title can hold
- **THEN** no task is created and the field says that the title is too long to encrypt

### Requirement: Part of the day phrases
While the user's Day parts preference (OpenSpec `day-parts`) is on, the parser SHALL recognise `this morning` and `this afternoon`, which make the task due today with that part, and a part word (`morning`, `afternoon`, `evening`) directly after a date phrase, which sets that date with that part (Evening as the evening flag), each with its bundled equivalents in every active language (en, de, fr, it, es, pt). A part word anywhere else SHALL stay in the title. While the preference is off these phrases SHALL not be parsed; `tonight` and `this evening` SHALL keep their meaning in every mode. A time still sets the due time. Each SHALL show a dismissable chip. The TypeScript parser and the Go port SHALL agree on shared vectors, and `POST /api/v1/quick-add/parse` SHALL accept an optional `day_parts` boolean that turns the phrases on or off; when the request leaves it out, the route SHALL use the signed-in account's Day parts preference (`user_prefs.day_parts`), and an explicit `day_parts` SHALL win over the preference in both directions.

#### Scenario: Tomorrow morning
- **WHEN** day parts are on and the user enters `Stretch tomorrow morning` on 2026-10-14
- **THEN** the task is titled `Stretch`, due 2026-10-15 with the part Morning, and a Morning chip is shown

#### Scenario: Title word stays literal
- **WHEN** day parts are on and the user enters `Morning run tomorrow`
- **THEN** the task is titled `Morning run`, due tomorrow, with no part

#### Scenario: German afternoon
- **WHEN** German is active, day parts are on and the user enters `Einkaufen heute Nachmittag`
- **THEN** the task is due today with the part Afternoon and titled `Einkaufen`

#### Scenario: Preference off
- **WHEN** day parts are off and the user enters `Call Ana this morning`
- **THEN** the task is titled `Call Ana this morning` with no date and no part

#### Scenario: Parse route follows the preference
- **WHEN** an account with day parts on calls `POST /api/v1/quick-add/parse` with `Stretch tomorrow morning` and no `day_parts`
- **THEN** the response is titled `Stretch` with the part Morning

#### Scenario: Explicit day_parts wins
- **WHEN** an account with day parts on sends `day_parts: false`, or an account with day parts off sends `day_parts: true`
- **THEN** the phrases are respectively not read and read, whatever the preference

### Requirement: Energy tokens
While the Energy levels switch (OpenSpec `task-energy`) is on, the quick-add line SHALL recognise `~deep`, `~medium` and `~low`, and any start of them, `~minimal` and any start of it that is not a start of Medium (`~mi`), and the person's own name for that level or a start of it (OpenSpec `task-energy` "A level of one's own"), read without its spaces and accents, ignoring case, in every interface language, as the task's energy. Deep, Medium and Low SHALL win over the own name. A recognised token SHALL be removed from the title and shown as a dismissable chip; the last energy token on the line SHALL win. `~` followed by anything else SHALL stay in the title. Typing `~` SHALL suggest the three values, and the own level by its name while it has one. While the switch is off the token SHALL not be parsed or suggested. Parsing SHALL be deterministic and offline, and the web and server parsers SHALL agree through the shared vectors.

#### Scenario: Token in a full line
- **WHEN** the switch is on and the user enters `Draft the strategy #Work ~deep +2h`
- **THEN** the task is titled `Draft the strategy`, in "Work", with a 120-minute estimate and energy Deep, and the preview shows a "Deep energy" chip

#### Scenario: Prefix and language
- **WHEN** German is active, the switch is on and the user enters `Rechnungen ablegen ~L`
- **THEN** the task is titled `Rechnungen ablegen` with energy Low

#### Scenario: Not a token
- **WHEN** the switch is on and the user enters `Dinner for ~6 people`
- **THEN** the title is `Dinner for ~6 people` and no energy is set

#### Scenario: Switch off
- **WHEN** the switch is off and the user enters `Call ~low`
- **THEN** the title is `Call ~low` and no chip is shown

#### Scenario: Same in the CLI
- **WHEN** the line `Sort receipts ~low` is parsed by the CLI's quick add
- **THEN** the result equals the web parser's, as pinned by the shared vectors

#### Scenario: The own name
- **WHEN** the switch is on, the level below Low is named "Sick day" and the user enters `Drink water ~sick`
- **THEN** the task is titled `Drink water` with energy `minimal`, and the preview shows the name

#### Scenario: A name like a fixed level
- **WHEN** the level is named "Lowest" and the user enters `Tidy up ~low`
- **THEN** the task's energy is Low, and the suggestion for "Lowest" inserts `~minimal`

#### Scenario: Name the server cannot read
- **WHEN** an end-to-end encrypted account sends `Drink water ~sick` to the server's quick add
- **THEN** `~sick` stays in the title, and `~minimal` sets the energy

### Requirement: Bare month names
A month name alone (without a day) SHALL be a date only while the line has no complete date phrase after it: a later relative day word, weekday, relative period, month and day, numeric date or `tonight`/`this morning` phrase SHALL replace it, and the month word SHALL then stay in the title. A second month name alone SHALL not replace the first. A month name alone directly after `from`, `since`, `of`, `for` or a bundled equivalent (`seit`, `von`, `vom`, `ab`, `für`; `depuis`, `de`, `du`, `des`; `da`, `dal`, `di`, `del`; `desde`, `de`, `del`; `desde`, `de`, `do`) SHALL stay text and set no date. The TypeScript parser and the Go port SHALL agree on shared vectors.

#### Scenario: Month in passing, date at the end
- **WHEN** today is Wednesday 2026-10-28 and the user enters `Collect the invoices from September and send them to the accountant next monday at 10am`
- **THEN** the task is due `{date: "2026-11-02", time: "10:00"}` and its title is `Collect the invoices from September and send them to the accountant`

#### Scenario: Month in passing in each language
- **WHEN** today is 2026-10-28 and the user enters, with that language active, `Rechnungen von September an den Steuerberater schicken nächsten Montag um 10 Uhr`, `Rassembler les factures de septembre pour le comptable lundi prochain à 10h`, `Raccogliere le fatture di settembre per il commercialista lunedì prossimo alle 10`, `Reunir las facturas de septiembre para el contador el próximo lunes a las 10` or `Juntar as faturas de setembro para o contador na próxima segunda às 10`
- **THEN** the task is due 2026-11-02 at 10:00 and the month word stays in the title

#### Scenario: A later date replaces a bare month
- **WHEN** today is 2026-10-28 and the user enters `September report tomorrow`
- **THEN** the task is due 2026-10-29 and its title is `September report`

#### Scenario: The only date phrase
- **WHEN** today is 2026-10-28 and the user enters `Pay rent in September`, `Miete zahlen im September`, `Payer le loyer en septembre`, `Pagare l'affitto a settembre`, `Pagar el alquiler en septiembre` or `Pagar o aluguel em setembro`, with that language active
- **THEN** the task is due 2027-09-01

#### Scenario: Month after "from" is text
- **WHEN** the user enters `File the invoices from September` or, with German active, `Rechnungen seit März ablegen`
- **THEN** no due date is set and the title is the line as typed

### Requirement: Every other phrases
The parser SHALL read "every other" before a unit or a weekday as a repeat every 2 of that unit: `every other day`, `week`, `month` and `year` SHALL set `every 2 days`, `every 2 weeks`, `every 2 months` and `every 2 years`, and `every other <weekday>` SHALL set `every 2 weeks on <weekday>`, with the task due on the first such weekday on or after today unless the line has its own date phrase; when the due date falls on that weekday the rule SHALL be stored as `every 2 weeks`, the form a 1.0 client reads (recurring-tasks, Rules a 1.0 client reads). `every N weeks on <weekday>` and its bundled equivalents (`alle 2 Wochen am Samstag`, `toutes les 2 semaines le samedi`, `ogni 2 settimane il sabato`, `cada 2 semanas los sábados`, `cada 2 semanas aos sábados`) SHALL set the same rule, stored the same way. The bundled equivalents SHALL be `jeden zweiten`, `jede zweite`, `jedes zweite`, `alle zwei`; `un … sur deux`, `une … sur deux`, `tous les deux`, `toutes les deux`; `ogni due`, `a giorni alterni`, `a settimane alterne`, `a mesi alterni`, `ad anni alterni`; `cada dos`; `a cada dois`, `a cada duas`, `cada dois`, `cada duas`. The phrase SHALL be removed from the title. A German ordinal weekday followed by "of the month" (`jeden zweiten Montag im Monat`) SHALL keep its monthly reading. The TypeScript parser and the Go port SHALL agree on shared vectors.

#### Scenario: Every other weekday
- **WHEN** today is Wednesday 2026-10-28 and the user enters `Send timesheet every other friday`
- **THEN** the title is `Send timesheet`, the task is due Friday 2026-10-30 and the rule is `every 2 weeks`

#### Scenario: Every other weekday with a date of its own
- **WHEN** today is Wednesday 2026-11-04 and the user enters `take the bins out today and repeat every other Saturday`
- **THEN** the title is `take the bins out`, the rule is `every 2 weeks on saturday`, the task is due 2026-11-04, and completing it makes it due Saturday 2026-11-07

#### Scenario: Every other weekday typed on that weekday
- **WHEN** today is Saturday 2026-11-07 and the user enters `take the bins out today and repeat every other Saturday`, `take the bins out every other Saturday` or `take the bins out every other saturday starting today`
- **THEN** the title is `take the bins out`, the task is due 2026-11-07 and the rule is `every 2 weeks`

#### Scenario: Every other unit
- **WHEN** today is 2026-10-28 and the user enters `Review budget every other week`, `Pay invoice every other month`, `Water ferns every other day` or `Renew passport every other year`
- **THEN** the rule is `every 2 weeks`, `every 2 months`, `every 2 days` or `every 2 years`, the task is due 2026-10-28 and the phrase leaves the title

#### Scenario: Every other weekday in each language
- **WHEN** today is 2026-10-28 and the user enters, with that language active, `Stundenzettel senden jeden zweiten Freitag`, `Envoyer la feuille de temps un vendredi sur deux`, `Inviare il foglio ore ogni due venerdì`, `Enviar la hoja de horas cada dos viernes` or `Enviar a folha de horas a cada duas sextas`
- **THEN** the rule is `every 2 weeks`, the task is due Friday 2026-10-30 and only the words before the phrase remain in the title

#### Scenario: Week interval on a weekday in each language
- **WHEN** today is 2026-11-04 and the user enters `Review every 2 weeks on friday`, or with that language active `Training alle 2 Wochen am Samstag`, `Sport toutes les 2 semaines le samedi` or `Correr cada 2 semanas los sábados`
- **THEN** the task is due Friday 2026-11-06 or Saturday 2026-11-07, the rule is `every 2 weeks` and only the words before the phrase remain in the title

#### Scenario: Every other unit in each language
- **WHEN** the user enters, with that language active, `jede zweite Woche`, `une semaine sur deux`, `ogni due settimane`, `a settimane alterne`, `cada dos semanas` or `a cada duas semanas` after a title
- **THEN** the rule is `every 2 weeks`

### Requirement: Time sector phrases
While the user's time sectors switch is on (OpenSpec `time-sectors`), the parser SHALL recognise these phrases, each with its bundled equivalent in every active language, and set the task's sector to the matching period on the viewer's local date and week start, with a dismissable chip:
- `this week`, `this month`, `this quarter` and `next quarter`;
- `sometime` followed by `this week`, `next week`, `this month`, `next month`, `this quarter` or `next quarter`.

`next week` and `next month` alone SHALL keep their date meaning. A line that also holds a date phrase SHALL take the date and keep the sector phrase in the title. While the switch is off, no sector phrase SHALL be recognised. The web parser and the Go parser (used by `ot add`, the quick-add parse route and the importer) SHALL produce the same result, pinned by shared vectors with the switch on and off. The quick-add parse route SHALL return the sector in its `fields` as `sector` and read the switch from the account's preference.

#### Scenario: This week
- **WHEN** the switch is on, today is 2026-10-28 with Monday weeks, and the user enters `Draft the budget this week #Work`
- **THEN** the task is titled `Draft the budget`, in "Work", with the sector `2026-W44` and no due date

#### Scenario: Next week keeps its date meaning
- **WHEN** the switch is on and the user enters `Call Ana next week` and then `Call Bo sometime next week`
- **THEN** the first task is due on the date `next week` gives today, and the second has the sector `2026-W45` and no due date

#### Scenario: Italian
- **WHEN** Italian is active, the switch is on and the user enters `Rinnovare l'assicurazione questo mese`
- **THEN** the task has the current month as its sector and the title `Rinnovare l'assicurazione`

#### Scenario: Switch off
- **WHEN** the switch is off and the user enters `Clean the garage this month`
- **THEN** the task is titled `Clean the garage this month` with no sector

#### Scenario: Date wins
- **WHEN** the switch is on and the user enters `Review this week plan friday`
- **THEN** the task is due Friday, titled `Review this week plan`, with no sector

### Requirement: A long panel title shows its start after editing
The title field on the task page and in the docked panel SHALL grow with its text so the whole title is visible, up to eight lines, and SHALL scroll inside itself only past that. Widening the panel SHALL reflow the title onto fewer lines. When the field loses focus and commits the edit, it SHALL scroll back to the start of the title, so the beginning is visible instead of the line the caret was on. The one-line inline title editor SHALL keep its current behaviour.

#### Scenario: A title of three lines
- **WHEN** the user opens a task whose title wraps to three lines in the panel
- **THEN** the field shows all three lines and the title remains editable in place

#### Scenario: More than eight lines
- **WHEN** a title is longer than eight lines
- **THEN** the field shows eight lines and scrolls inside itself while it is edited

#### Scenario: Leaving a long panel title
- **WHEN** the user edits a panel title long enough to scroll the field and then leaves it by clicking elsewhere or pressing Enter
- **THEN** the field shows the beginning of the title, not the line it was scrolled to

### Requirement: Connectors before a recurrence phrase
A connector directly before a recurrence phrase, or before the start phrase in front of it, SHALL be part of the recurrence phrase and SHALL leave the title with it: `and repeat`, `and repeating`, `repeat`, `repeating`, `repeats`, `recurring`, `and then`, `then` and `and`, and in the other bundled languages `und wiederholen`, `wiederholen`, `und dann`, `dann`, `und`; `et répéter`, `répéter`, `et ensuite`, `et puis`, `puis`, `et`; `y repetir`, `repetir`, `y luego`, `luego`, `y después`, `y`; `e ripeti`, `ripeti`, `ripetere`, `e poi`, `poi`, `e`; `e repetir`, `repetir`, `e depois`, `depois`, `e`. A connector without a recurrence phrase after it SHALL stay in the title. Dismissing the recurrence chip SHALL keep the connector in the title with the rest of the phrase. The TypeScript parser and the Go port SHALL agree on shared vectors.

#### Scenario: And repeat
- **WHEN** today is 2026-11-04 and the user enters `Water plants repeat every monday`, `Water plants repeating every monday` or `Call mom tomorrow and then every sunday`
- **THEN** the titles are `Water plants` and `Call mom`, with the rules `every monday` and `every sunday`

#### Scenario: Connectors in each language
- **WHEN** today is 2026-11-04 and the user enters, with that language active, `Müll rausbringen heute und dann jeden zweiten Samstag`, `Sortir les poubelles aujourd'hui et répéter un samedi sur deux`, `Sacar la basura hoy y repetir cada dos sábados`, `Portare fuori la spazzatura oggi e poi ogni due venerdì` or `Levar o lixo hoje e repetir a cada duas sextas`
- **THEN** only the words before the date remain in the title, the task is due 2026-11-04 and the rule is `every 2 weeks on saturday` or `every 2 weeks on friday`

#### Scenario: Repeat in a title
- **WHEN** the user enters `Repeat the test`, `Repeat the test tomorrow`, `Test wiederholen`, `Répéter la scène`, `Repetir el examen`, `Ripetere il test` or `Repetir o teste`
- **THEN** no rule is set and the word stays in the title

### Requirement: A wrapping line and notes in quick add
Quick add's field SHALL wrap a long title onto further lines and grow with it up to five lines, then scroll vertically; it SHALL never scroll sideways. The title SHALL stay one line of text: Enter SHALL add the task, and a line break pasted into a field that holds text, or dictated, SHALL become a space (a multi-line paste into an empty field stays the paste offer). The controls beside the field SHALL stay beside its first line, and the inline tints SHALL wrap with the text.

Shift+Enter in the field SHALL open a notes field under it and move the caret there, except in the command bar's Add mode, where Shift+Enter keeps adding and opening the task, and on a screen that has its own notes field for the new task (the share screen). On a touch screen where no hardware keyboard has been seen, Shift is the on-screen keyboard's own capital (iOS turns it on after a full stop), never a chord: there Enter SHALL add the task whether or not Shift is reported, in the field and in the command bar's Add mode alike, and the notes field opens with its button. The text of the notes field SHALL be saved as the new task's notes, trimmed and never parsed, in the same local operation that creates the task, so it works offline and converges like any task field. In the notes field Enter SHALL add the task, Shift+Enter SHALL insert a line break, and Backspace in the empty field SHALL close it and put the caret at the end of the title. The notes field SHALL grow up to six lines, then scroll. After an add both fields SHALL be empty and the notes field closed.

#### Scenario: A long title wraps
- **WHEN** the user types a title longer than the field's width
- **THEN** the field shows it on two or more lines with no sideways scroll, and Enter adds the task with the whole title

#### Scenario: Notes while adding
- **WHEN** the user types `Read the article tomorrow`, presses Shift+Enter, types `https://example.com/article` and presses Enter
- **THEN** a task "Read the article" due tomorrow is added with the notes `https://example.com/article`, and quick add is empty with its notes field closed

#### Scenario: Notes are never parsed
- **WHEN** the notes field holds `tomorrow #work p1` and the line holds `Pay rent`
- **THEN** the task "Pay rent" is added with no date, project or priority from the notes, and its notes read `tomorrow #work p1`

#### Scenario: Closing empty notes
- **WHEN** the notes field is open and empty and the user presses Backspace
- **THEN** the notes field closes and the caret is at the end of the title

#### Scenario: The command bar keeps add and open
- **WHEN** the user presses Shift+Enter in the command bar's Add mode
- **THEN** the task is added and opened, and no notes field opens

#### Scenario: The on-screen keyboard's capital does not open the notes
- **GIVEN** a phone with no hardware keyboard, its on-screen keyboard showing a capital after a dictated full stop
- **WHEN** the user presses Enter in quick add's field and the press says Shift
- **THEN** the task is added and no notes field opens

### Requirement: Quick add keeps its draft
Quick add in a list, the phone's quick-add sheet and the command bar's Add mode SHALL each keep its unsent line, its notes and the words kept as text in this browser's storage, so leaving the field, closing the sheet or the bar, moving to a view without quick add, or reloading the page SHALL bring the same draft back the next time that quick add opens. The draft SHALL be removed when the task is added and when both the line and the notes are emptied. Text the quick add is opened with (a share, a widget, a notification) SHALL take the place of the draft. Signing out SHALL remove every draft, so the next person on the device never sees it. The draft is kept on the device only and is never synced.

#### Scenario: The draft comes back
- **WHEN** the user types `Call the bank about` in the phone's quick-add sheet, closes the sheet and opens it again
- **THEN** the field holds `Call the bank about`, and adding the task leaves the next opening empty

#### Scenario: Sign-out removes the draft
- **WHEN** a draft is kept and the user signs out
- **THEN** after signing in again every quick add opens empty

### Requirement: Composition is not a commit
In quick add, and while a task title is being edited, Enter SHALL NOT create the task, save the title or apply parsed attributes while an input method is composing. Enter after composition has ended SHALL commit as that field already specifies. This SHALL hold in every interface language. It SHALL hold offline, and it SHALL store nothing of its own.

#### Scenario: Quick add while composing
- **WHEN** an input method is composing in quick add and the user presses Enter
- **THEN** no task is created and the field keeps what was being composed

#### Scenario: Title while composing
- **WHEN** an input method is composing in a task title and the user presses Enter
- **THEN** the title is not saved and no parsed attribute is applied

#### Scenario: Enter after composition
- **WHEN** composition has ended and the user presses Enter on a quick-add line
- **THEN** the task is created as it is for a line typed without an input method, including while the device is offline

### Requirement: Links in quick add
In every quick add (the list's line, the phone's sheet, the capture screen, the command bar's Add mode and each line of a multi-line paste), a whitespace-separated token that starts with `http://` or `https://` and names a host SHALL be recognised as a link token, on by default: tinted in the field, previewed as a dismissible chip reading its host without `www.`, and on save written as a link attachment of the new task, named after its host, and removed from the title. Trailing `.`, `,`, `;`, `:`, `!`, `?` and an unbalanced closing bracket SHALL not be part of the URL and SHALL leave the title with it. Dismissal, double quotes and the per-device parsing switch SHALL apply as to every token. At most five links per line SHALL become attachments, and the others SHALL stay in the title. A line whose title would otherwise be empty SHALL keep the URL as its title with no chip. A link equal to the task's origin URL, or one the task already has, SHALL not be attached again, and the links SHALL be listed in the order typed. A line with a link SHALL never reuse an item of a reusable list. On a device with no signed-in account yet, links SHALL not be read, so they stay in the title where they were typed. The task and its link attachments SHALL be written as one local operation set, visible at once, uploaded together and converging like any attachment; one Undo SHALL remove them all. The task panel's title field and the inline title editor SHALL read links typed during the current edit the same way and, on commit, attach them to the edited task in the same undoable change; text that was in the title when the edit began SHALL never be read. Routines SHALL not parse links. `POST /api/v1/quick-add/parse` SHALL report the links as `fields.links` (the URLs in line order) with chips of kind `link` reading the host, and `ot add` SHALL attach them like the app (named after the host, compared with the scheme and host case, a default port and an empty path normalised), matching the shared quick-add vectors; with an agent token, which may not attach, `ot add` SHALL keep them in the title.

#### Scenario: A link becomes an attachment
- **WHEN** the user enters `Review the mockup https://example.com/mockup tomorrow` in Today's quick add
- **THEN** a task "Review the mockup" due tomorrow is created with one link attachment to `https://example.com/mockup` named "example.com", and a chip read `example.com` before saving

#### Scenario: Dismissed link stays in the title
- **WHEN** the user dismisses the link chip, or types `Read https://example.com/post ` (with the space) and presses Backspace twice at the end of the line
- **THEN** the task is titled `Read https://example.com/post` and has no attachment

#### Scenario: Quoted link is text
- **WHEN** the user enters `Note "https://example.com" for later`
- **THEN** the title is `Note https://example.com for later` and no attachment is created

#### Scenario: Sentence punctuation
- **WHEN** the user enters `Read the spec at https://example.com/a(b).`
- **THEN** the attachment's URL is `https://example.com/a(b)` and the title is `Read the spec at`

#### Scenario: Offline
- **WHEN** the device is offline and the user enters `Book https://example.com/hotel #Trip`
- **THEN** the task appears in Trip with its link attachment at once, both survive a reload, and both upload in the next successful sync

#### Scenario: Only a link
- **WHEN** the user enters `https://example.com/article`
- **THEN** no chip is shown and the task is titled `https://example.com/article` with no attachment

#### Scenario: Other schemes
- **WHEN** the user enters `Open javascript:alert(1) ftp://example.com/f`
- **THEN** no link chip is shown and the whole line is the title

#### Scenario: A link typed while editing a title
- **WHEN** a task is titled "Call the bank" and the user appends ` https://bank.example/contact` in the panel title and presses Enter
- **THEN** the title is "Call the bank", the task has a link attachment to `https://bank.example/contact`, and one Undo removes both changes

#### Scenario: A link already in the title stays
- **WHEN** a task is titled "Read https://example.com/post" and the user appends ` today` in the panel title and commits
- **THEN** the title is "Read https://example.com/post", the task is due today and has no new attachment

#### Scenario: A routine keeps its URL
- **WHEN** a routine creates a task from the line `Pay https://bank.example/bill`
- **THEN** the task is titled `Pay https://bank.example/bill` and has no attachment

### Requirement: Pasting files into quick add
In every quick add that creates tasks except the capture screen, which lists shared files itself, a paste whose clipboard data holds one or more files or images SHALL put nothing into the title and SHALL list the files as pending files under the field, each with its name as text and a remove control named after the file, the list announced to screen readers. A paste without files SHALL behave as before: plain text, a pasted list (paste-to-tasks) and a pasted link (links in quick add) are unchanged. Adding the task SHALL write it and its pending files as attachments in one local operation set, with the same per-file limit, quota, encryption and messages as files added in the task panel, visible at once, uploaded after sync and converging like any attachment, and removed together by one Undo; a pasted list confirmed while files are pending SHALL give them to its first task. A file the server's limit or the quota refuses, and a paste while signed out, while attachments are turned off or on a demo instance, SHALL list nothing and SHALL show the reason under the field. No file type SHALL be refused or allowed beyond the attachment rules, and a file's content SHALL never be rendered. A line with pending files SHALL never reuse an item of a reusable list.

#### Scenario: A pasted screenshot is saved with the task
- **WHEN** the user types `Fix the header` in Today's quick add, pastes a screenshot and presses Enter
- **THEN** the field keeps `Fix the header`, a pending file named after the paste is listed under it before saving, and the task "Fix the header" is created with that file as its attachment

#### Scenario: Removed before saving
- **WHEN** the user pastes a file, activates its remove control and adds the task
- **THEN** the task is created without an attachment

#### Scenario: Text paste is unchanged
- **WHEN** the user pastes the text `Call Anna` into quick add
- **THEN** the field reads `Call Anna` and no pending file is listed

#### Scenario: Over the limit
- **WHEN** the server allows files of at most 10 MB and the user pastes a 12 MB file
- **THEN** no pending file is listed and the field shows that the file is 12 MB and files may be at most 10 MB on this server

#### Scenario: Offline
- **WHEN** the device is offline and the user adds a task with a pasted image
- **THEN** the task and its attachment appear at once, the image waits on the device, and it uploads after the next successful sync

### Requirement: Field buttons in quick add in a list
While recognition is on and the window is at least 640 px wide, quick add in a list SHALL show, beside the calendar button of "A calendar in quick add on the web", a Priority, a Project and a Label button. The Priority or Project button for a field the line does not set, and the Label button always, SHALL start that field's token at the end of the line (`p`, `#`, `@`, after one space), keep the field focused and open the suggestions for it (the levels `p1`–`p4`, the projects, the labels), so a second label can be added; a bare token of that field already ending the line SHALL be reused rather than doubled. The Priority or Project button for a field the line sets SHALL select the words that set it. A button for a field the line sets SHALL show in the default tone. Picking a suggestion SHALL write the same token as typing it, so the chips and the saved task come from parsing exactly as typed text does. A click SHALL keep the focus in the field; each button SHALL be reachable with the keyboard after the field and named by its field. Starting a priority from the palette's Priority row or the phone sheet's priority tool SHALL open the same levels. The buttons write only the line, so they have no offline or convergence behaviour of their own.

#### Scenario: Pick a project
- **WHEN** the user types `Buy primer` in a list's quick add, clicks Project and picks Home
- **THEN** the line reads `Buy primer #Home`, the field keeps focus, and adding saves the task in Home

#### Scenario: Pick a priority
- **WHEN** the user types `Call the bank`, clicks Priority and picks `p1`
- **THEN** the line reads `Call the bank p1` and adding saves the task with priority 1

#### Scenario: A label
- **WHEN** the user types `Fix the bike`, clicks Label and picks errands
- **THEN** the line reads `Fix the bike @errands` and adding saves the task with that label

#### Scenario: A set project
- **WHEN** the line reads `Buy primer #Home` and the user clicks Project
- **THEN** `#Home` is selected in the field

#### Scenario: A second label
- **WHEN** the line reads `Fix the bike @errands`, the user clicks Label and picks home
- **THEN** the line reads `Fix the bike @errands @home` and adding saves the task with both labels

#### Scenario: A bare token is reused
- **WHEN** the line reads `Buy primer #` and the user clicks Project
- **THEN** the line still reads `Buy primer #` and the projects are listed

#### Scenario: Recognition off
- **WHEN** recognition is off in the quick-add settings
- **THEN** no field button is shown beside the field

### Requirement: A time already past today means tomorrow
When a quick-add line has a time and no date phrase, no time that fixes its own date (`in 2 hours`), no recurrence start phrase and no deadline of today, and that time is earlier than now on the viewer's logical today, the due date SHALL be the first day after the logical today on which that time is still ahead of now; a time still ahead, or exactly now, SHALL stay today. A day the line names (`today`, `tonight`, a part of the day, a weekday, a date, or a deadline of today such as `by today`) SHALL keep its date even when the time has passed. A recurrence without a date or start phrase SHALL start on its first occurrence on or after that day in that case, so the first occurrence is the first one whose time is still ahead. The comparison SHALL use the viewer's day start: while the wall clock is before the day start, now belongs to the calendar day after the logical today, so a time between midnight and now falls two days after the logical today. A routine run SHALL NOT apply this rule: it reads a line's times against the run's day, so a run that starts late keeps a passed time on that day. The due chip SHALL show the resolved day before the task is saved. Parsing stays pure and offline: the reference date, time and day start come from the device, the result is written as the usual local operation set and converges like any created task.

#### Scenario: A past time is tomorrow
- **WHEN** it is 16:05 on Friday 2026-10-09 and the user enters `Get milk at 4pm` or `Get milk 4pm`
- **THEN** the title is `Get milk` and the task is due `{date: "2026-10-10", time: "16:00"}`

#### Scenario: A time still ahead is today
- **WHEN** it is 15:59 on 2026-10-09 and the user enters `Get milk at 4pm`
- **THEN** the task is due `{date: "2026-10-09", time: "16:00"}`

#### Scenario: Exactly now and one minute past
- **WHEN** the user enters `Get milk at 4pm` at 16:00, and again at 16:01, on 2026-10-09
- **THEN** the first task is due 2026-10-09 and the second 2026-10-10, both at 16:00

#### Scenario: An explicit today stays today
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Get milk today 4pm`, or `Call tonight at 7pm` at 20:00
- **THEN** the task is due on 2026-10-09 at the typed time, which is overdue

#### Scenario: A relative time is unchanged
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Call in 2 hours`
- **THEN** the task is due `{date: "2026-10-09", time: "18:05"}`

#### Scenario: A recurrence starts on its next occurrence still ahead
- **WHEN** it is 16:05 on Friday 2026-10-09 and the user enters `Stretch every day at 4pm`, or at 10:00 `Gym every friday at 7am`
- **THEN** the first is due `{date: "2026-10-10", time: "16:00"}` with the rule `every day`, and the second `{date: "2026-10-16", time: "07:00"}` with the rule `every friday`

#### Scenario: A start phrase keeps its date
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Stretch every day starting today at 4pm`
- **THEN** the task is due `{date: "2026-10-09", time: "16:00"}` with the rule `every day`

#### Scenario: The day start
- **WHEN** the day start is 04:00, it is 01:00 on Saturday 2026-10-10 so the logical today is Friday 2026-10-09, and the user enters `Call at 4pm` or `Call at 2am`
- **THEN** the task is due on 2026-10-10 at 16:00 or 02:00, and the chip reads Tomorrow

#### Scenario: A time between midnight and now before the day start
- **WHEN** the day start is 04:00, it is 01:00 on Saturday 2026-10-10 so the logical today is Friday 2026-10-09, and the user enters `Call at 12:30am`
- **THEN** the task is due `{date: "2026-10-11", time: "00:30"}`, the first 00:30 still ahead

#### Scenario: A deadline of today names the day
- **WHEN** it is 10:00 on 2026-10-09 and the user enters `Call 9am by today` or `Call at 9am by tonight`
- **THEN** the task is due `{date: "2026-10-09", time: "09:00"}` with the deadline 2026-10-09, not a due date after its deadline

#### Scenario: A routine run reads times against the run's day
- **WHEN** a routine scheduled at 09:00 runs late, at 12:00 on 2026-10-21, and its Create tasks step reads the line `Standup at 9:30`
- **THEN** the task is due `{date: "2026-10-21", time: "09:30"}`, the run's day, on the server and in a device run alike

#### Scenario: The device's time zone
- **WHEN** the device is in Tokyo and it is 07:05 UTC on 2026-10-09 (16:05 there), and the user enters `Get milk at 4pm`
- **THEN** the task is due `{date: "2026-10-10", time: "16:00"}`, where a device in UTC would make it today

#### Scenario: The chip shows the resolved day
- **WHEN** it is 16:05 and the user types `Get milk at 4pm` in quick add
- **THEN** before saving, the due chip reads Tomorrow with the time

#### Scenario: Offline
- **WHEN** the device is offline at 16:05 and the user enters `Get milk at 4pm`
- **THEN** the task is created locally due tomorrow at 16:00 and uploads when the device reconnects, converging like any created task

### Requirement: Floating pickers in quick add in a list
In quick add in a list on the web, the calendar of the calendar button SHALL open as a floating panel on the overlay surface, anchored under the button and kept inside the viewport, over the list rather than pushing it down. The quick add line SHALL count as inside the panel, so a press in its field or a move between its buttons keeps it open. A press outside the line and the panel, or the focus leaving both, SHALL close it, so it never covers the focused control; Escape anywhere in the line or the panel and the button SHALL close it too, and Escape inside the panel SHALL return the focus to the field. A pick SHALL keep it open, showing the picked day. The field SHALL keep the focus while the panel is used with a pointer, and the panel's controls SHALL come after the field's buttons in keyboard order. The suggestions opened by the Priority, Project and Label buttons SHALL open anchored to the button that opened them, for as long as they are the suggestions of the token that button started; suggestions for a token typed by hand SHALL open under the field. The phone's quick add sheet and the quick-add palette keep their pickers in place. The pickers write only the line, so they have no offline or convergence behaviour of their own.

#### Scenario: Calendar floats under its button
- **WHEN** the user types `Plan the trip` in Today's quick add and clicks the calendar button
- **THEN** the calendar opens on a floating surface under the button, the list below stays where it was, and the field keeps focus

#### Scenario: Tabbing out closes the calendar
- **WHEN** the calendar of a list's quick add is open and the user tabs past its last control
- **THEN** the calendar closes, so the control that receives the focus is not covered

#### Scenario: A press in the field keeps the calendar
- **WHEN** the calendar of a list's quick add is open and the user clicks in the field to fix a typo
- **THEN** the calendar stays open

#### Scenario: A press outside closes the calendar
- **WHEN** the calendar of a list's quick add is open and the user clicks on the page outside it
- **THEN** the calendar closes and the line keeps its text

#### Scenario: Priority next to the flag
- **WHEN** the user types `Call the bank` and clicks the Priority button
- **THEN** the levels open under the Priority button, and picking `p1` makes the line read `Call the bank p1`

#### Scenario: A typed token
- **WHEN** the user types `Buy primer #` in the line
- **THEN** the projects open under the field

### Requirement: Assignee token
In every quick add (the list's line, a section's add row, the phone's sheet, the command bar's Add mode and each line of a multi-line paste), a whitespace-separated token of `&` followed by letters, digits, `.`, `_`, `-` or `'` (a trailing comma dropped) SHALL name the task's assignee among the members of its target project: the line's `#project`, else the project the field adds to. A member SHALL answer to their whole name without spaces, its first word and the part of their email before `@`, ignoring case and accents; one exact match SHALL win, else one prefix match. The first `&` token that names a member SHALL set the assignee, be removed from the title and be previewed as a dismissible chip reading the member's name; every other `&` token SHALL stay in the title. Without a target project, or when the target is not shared, `&` tokens SHALL stay in the title with no chip, unless one names someone in People (people "Name someone while adding a task"). In a shared target, a token that names several members SHALL stay in the title with a grey chip that says so without naming anyone; one that names nobody SHALL do the same unless it names someone in People. Only members of projects the field offers SHALL ever be matched, so a name from another workspace never resolves. A `&` alone or inside a word SHALL be text. Dismissal and double quotes SHALL apply as to every token. Typing `&` SHALL list the target project's members, narrowed as typed, while it has any, then the user's people, with no Create entry; picking one SHALL insert a token that names exactly that member. The command bar SHALL show an Assignee row when the line sets one. The assignee SHALL be written as the task's `assignee_id` in the task's creating batch, offline included, and the server's membership check SHALL apply as to any assignment. Parsing SHALL be deterministic and offline, and the web and server parsers SHALL agree through the shared vectors, which name no people.

#### Scenario: Assign while adding
- **WHEN** the user is in the shared project "Flat", whose members include Vanessa Rossi, and enters `Take out the bins tomorrow &vanessa`
- **THEN** the task "Take out the bins" is due tomorrow and assigned to Vanessa Rossi, and the preview showed a chip reading "Vanessa Rossi"

#### Scenario: The line's project decides
- **WHEN** the user is in the shared project "Office", whose members include Vanessa Bianchi, and enters `#flat Water plants &vanessa`
- **THEN** the task goes to "Flat" assigned to Vanessa Rossi, and `&vanessa #flat` gives the same task

#### Scenario: Prefix, first name and email name
- **WHEN** "Flat" has Sam Lee (sam's email starts with `sl@`) and Samira Haddad, and the user enters `Bins &sam`, `Bins &sl` or `Bins &samira`
- **THEN** the first two assign Sam Lee and the third Samira Haddad, while `Bins &sa` assigns nobody, keeps `&sa` in the title and shows "2 members match “sa”"

#### Scenario: Nobody else to assign
- **WHEN** the user, with nobody named Vanessa in People, enters `Bins &vanessa` in the Inbox, in Today without a `#project`, or in a project that is not shared
- **THEN** the title is `Bins &vanessa`, nobody is assigned and no chip is shown

#### Scenario: Another project's member
- **WHEN** Vanessa Bianchi is a member of "Office" only and the user enters `Call &bianchi` in "Flat"
- **THEN** nobody is assigned, the title keeps `&bianchi` and the grey chip says no member matches

#### Scenario: Not a token
- **WHEN** the user enters `Fish & chips for R&D` in "Flat"
- **THEN** the title is unchanged and no chip is shown

#### Scenario: Suggestions
- **WHEN** the user types `Bins &va` in "Flat"
- **THEN** a list under the field offers Vanessa Rossi, and Enter turns the line into `Bins &Vanessa ` with her chip

#### Scenario: Offline
- **WHEN** the device is offline and the user enters `Bins &vanessa` in "Flat"
- **THEN** the task appears assigned to Vanessa at once, survives a reload, and uploads with its assignee in the next successful sync

#### Scenario: Same in both parsers
- **WHEN** an assignee line of the shared vectors is parsed by the web and the server parsers with the same members
- **THEN** both give the same title and assignee

### Requirement: Relative times in hours and minutes
The parser SHALL read `in N hours` and `in N minutes`, with the hour and minute words of every bundled language and a one-word count (`in an hour`, `in a minute`), as the clock time N hours or N minutes after now, at minute precision. When that time falls after midnight the due date SHALL be the following day, or later for a large N. The phrase fixes its own date, so "A time already past today means tomorrow" SHALL NOT move it. Parsing stays pure and offline: now comes from the device, and the result is the usual floating `{date, time}` due, written and converged like any created task.

#### Scenario: Minutes from now
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Call in 5 minutes`
- **THEN** the title is `Call` and the task is due `{date: "2026-10-09", time: "16:10"}`

#### Scenario: Minutes past the hour
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Call in 90 min`
- **THEN** the task is due `{date: "2026-10-09", time: "17:35"}`

#### Scenario: Minutes past midnight
- **WHEN** it is 23:50 on 2026-10-09 and the user enters `Leave in 30 minutes`
- **THEN** the task is due `{date: "2026-10-10", time: "00:20"}`

#### Scenario: Hours past midnight keep the minutes
- **WHEN** it is 22:45 on 2026-10-09 and the user enters `Call in 3 hours`
- **THEN** the task is due `{date: "2026-10-10", time: "01:45"}`

#### Scenario: Another language
- **WHEN** it is 16:05 on 2026-10-09, German is active, and the user enters `Tee in 10 Minuten`
- **THEN** the title is `Tee` and the task is due `{date: "2026-10-09", time: "16:15"}`

### Requirement: Start phrases
The parser SHALL recognise a start word (English `start` or `starts`, or its bundled equivalent in each active language) directly before a date phrase, and SHALL set the task's start to that date instead of its due date; a time directly after the date SHALL set the task's start time. A start word directly before a time alone SHALL set the start to today at that time. The start SHALL get its own chip, and dismissing it SHALL keep the words as text. A start word with no date or time after it SHALL stay in the title. A dated start SHALL keep the line from being parked in Someday. The words that give a repeating rule its first date (`every monday starting november 2`) SHALL keep that meaning. Only the first start phrase in a line SHALL count. A line that sets a start and no due date SHALL take no due date from the view it is typed in. The task's start is written through the op log like any other field, so it works offline and converges by the per-field rule. The web parser and the CLI's parser SHALL give the same result for every shared vector.

#### Scenario: Start date and time
- **WHEN** today is Wednesday 2026-10-14 and the user enters `Write report start friday 9am`
- **THEN** the task is titled `Write report`, has no due date, starts `2026-10-16` at 09:00, and a start chip is shown

#### Scenario: Time alone
- **WHEN** the user enters `Write report start at 9am` on 2026-10-14
- **THEN** the task starts `2026-10-14` at 09:00 with no due date

#### Scenario: With a due date and a deadline
- **WHEN** the user enters `Essay start monday due friday deadline 20 october` on 2026-10-14
- **THEN** the task starts `2026-10-19`, is due `2026-10-16` and has the deadline `2026-10-20`

#### Scenario: A start word without a date
- **WHEN** the user enters `Start the essay tomorrow`
- **THEN** the task is titled `Start the essay`, due tomorrow, with no start

#### Scenario: Dismissed chip
- **WHEN** the user dismisses the start chip of `Write report start friday`
- **THEN** the title is `Write report start friday` and the task has no start and no due date

#### Scenario: Other languages
- **WHEN** German is active and the user enters `Bericht Beginn Freitag 9 Uhr` on 2026-10-14
- **THEN** the task is titled `Bericht` and starts `2026-10-16` at 09:00

#### Scenario: Rules are unchanged
- **WHEN** the user enters `Water plants every monday starting november 2`
- **THEN** the rule is `every monday`, the first date is `2026-11-02` and the task has no start

#### Scenario: Typed in Today
- **WHEN** the user enters `Essay start monday` in Today
- **THEN** the task starts Monday and has no due date

### Requirement: Add and open from quick add
In a list's quick add (the list's line and a section's add row) Ctrl+Enter, or ⌘+Enter on a Mac, SHALL add the task exactly as Enter does (the view's defaults, the add position, an `o` anchor) and then open it: in the side panel on a page that keeps one, otherwise as its page. No note about where the task went SHALL follow. The key SHALL work from the quick-add notes field too, and in the command bar's Add mode, which keeps Shift+Enter as well. Enter SHALL keep adding and leave the box ready for the next task. The task is written with the same create op as Enter, offline included.

#### Scenario: Add and open from a project
- **WHEN** the user is in the project House with the side panel, types `Paint the fence tomorrow` in its quick add and presses Ctrl+Enter
- **THEN** the task `Paint the fence` is created in House, due tomorrow, and opens in the side panel, and the quick add is empty

#### Scenario: From the notes
- **WHEN** the user types `Book the hotel`, presses Shift+Enter, writes `near the station` in the notes and presses ⌘+Enter
- **THEN** the task is created with those notes and opens

#### Scenario: Enter still stays
- **WHEN** the user types `Call Ana` in a list's quick add and presses Enter
- **THEN** the task is created and the box is ready for the next task, with no task opened

### Requirement: Time ranges
A quick-add line SHALL read a dashed time range, `H[:MM][am|pm]` then a hyphen or an en dash then `H[:MM][am|pm]`, with or without spaces around the dash or before `am`/`pm` (`15:00-16:30`, `15-16`, `3-4pm`, `3pm-4:30pm`, `9:30–11`, `6:25 pm - 9 PM`), the same in every language. The start SHALL set the due time as a single time does, and the length SHALL set the estimate, unless the line also has an estimate token, which SHALL win. `am`/`pm` on one end SHALL apply to the other end when it has none and that keeps the start before the end. A range whose end is not after its start (past midnight) SHALL NOT be a range and SHALL stay in the title. Two bare hours SHALL be a range only after an "at" word or when the end hour is 13 or later; a dashed pair that the line's date order reads as a date SHALL stay a date. The due chip and the estimate chip SHALL cover the range's words, and dismissing either SHALL keep the whole range as text. Parsing stays pure and offline, and the task is written as one create op like any quick-add line.

#### Scenario: A range with spaces and pm words
- **WHEN** today is 2026-10-09 at 10:00 and the user enters `Exam 6:25 pm - 9 PM`
- **THEN** the title is `Exam`, the task is due `{date: "2026-10-09", time: "18:25"}` and its estimate is 155 minutes

#### Scenario: pm on the end
- **WHEN** today is 2026-10-09 at 10:00 and the user enters `Call 3-4pm`, then `Meet 11-1pm`
- **THEN** the first is due at 15:00 with a 60-minute estimate, and the second at 11:00 with a 120-minute estimate

#### Scenario: An estimate token wins
- **WHEN** the user enters `Call 15:00 - 16:00 +2h`
- **THEN** the task is due at 15:00 with a 120-minute estimate

#### Scenario: Not a range
- **WHEN** the user enters `Shift 22:00-02:00`, then `Buy 3-4 tomatoes`
- **THEN** both titles are the lines as typed, with no due date and no estimate

### Requirement: A reminder from quick add's tools
Every quick add with a tool row (the phone's sheet, a list's quick add line and the native sheets) SHALL offer a reminder by touch: a Reminder tool after the date tool that opens one row of presets (at the due time, 15 minutes, one hour and one day before, and tomorrow at 09:00) and Custom…, which writes the reminder word at the end of the line. A reminder picked there SHALL be written into the line as reminder words the parser reads back ("remind me 1 hour before"), so the reminder chip and the saved reminder come from parsing exactly as typed words do. A pick SHALL keep the reminders already on the line, and SHALL offer a reminder relative to the due only while the line has a due.

#### Scenario: Pick a reminder
- **WHEN** the line reads `Call the plumber tomorrow 17:00` and the user picks one hour before
- **THEN** the line reads `Call the plumber tomorrow 17:00 remind me 1 hour before`, a reminder chip reads `1 hour before`, the field keeps focus, and sending adds the task with a reminder at 16:00 tomorrow

#### Scenario: Words in the line's language
- **WHEN** the line's language is German, the line has a due and the user picks one hour before
- **THEN** the line ends with `erinnere mich 1 Stunde vorher`, and in every bundled language the words written parse back as the picked reminder

#### Scenario: A native shell that does not know the tool
- **WHEN** the native sheet of a shell generated from contract version 1 asks for a line's preview
- **THEN** the preview has no Reminder tool, and its other tools are as before

#### Scenario: No offset without a due
- **WHEN** the line reads `Call the plumber` and the user opens the reminder choices
- **THEN** only Tomorrow 09:00 and Custom… are offered

### Requirement: Catalan capture
The parser SHALL bundle Catalan. It SHALL activate Catalan when the interface language is Catalan, for a browser preference such as ca-ES, or for a device quick-add override containing ca, retain English, and offer the native name Català in quick-add settings. Parsing SHALL work offline and store resolved task values through the existing operation and convergence rules.

#### Scenario: Catalan date and time
- **WHEN** today is 2026-10-09, Catalan is active and the line is Trucar al dentista demà a les 15:30
- **THEN** the title is Trucar al dentista and the due date is 2026-10-10 at 15:30

#### Scenario: Elided month only next to a day
- **WHEN** Catalan is active and the line is Viatge 3 d’octubre a les 9
- **THEN** the title is Viatge and the task is due on the next 3 October at 09:00
- **AND** the line Pagar factures d’octubre keeps its whole text as the title with no due date

#### Scenario: Repeats and reminders
- **WHEN** Catalan is active and the line is Gimnàs cada dilluns i dijous, or Trucar demà recorda-m’ho 30 minuts abans
- **THEN** the first repeats every Monday and Thursday, and the second is due tomorrow with a reminder 30 minutes before

#### Scenario: Someday in Catalan
- **WHEN** Catalan is active and the line is Aprendre a navegar més endavant
- **THEN** the title is Aprendre a navegar and the task is parked in Someday

#### Scenario: Parity
- **WHEN** the shared Catalan vectors are parsed by TypeScript and Go with the same reference date and languages
- **THEN** both produce identical titles, dates, recurrence rules, reminders and deadlines

### Requirement: Simplified Chinese without spaces
Quick add SHALL read Simplified Chinese when `zh` is among the active languages, without spaces between words: relative days (今天, 明天, 后天, 大后天), weekdays with 下/这/本, month-day dates with an optional year, times with 上午/下午/晚上/中午 and 点/半/分, "N units later" (N天后), next week and next month, repeats (每天, 每周X, 每个工作日, 每N周, 每月N号, 每年), a date followed by 前 as the deadline, 截止 before a date, 今晚 as this evening, 有空的时候 as someday, with Chinese numerals and full-width digits. The recognised words SHALL leave the title without leaving a space between Chinese characters. A bare hour from 1 to 6 without a part of the day SHALL be in the afternoon; 一点 alone, past-week phrases (上周X), 昨天 and a passed 这周X SHALL stay text. The reader SHALL be downloaded only when `zh` is active and SHALL add nothing to the first load. Server-side quick add (API, email, CLI) MAY keep reading English for `zh`.

#### Scenario: Meeting tomorrow afternoon
- **WHEN** Chinese is active and the user types `明天下午3点开会`
- **THEN** the task is titled 开会 and is due tomorrow at 15:00, with one due chip over 明天下午3点

#### Scenario: Repeating run
- **WHEN** the user types `每周一三五跑步`
- **THEN** the task 跑步 repeats every Monday, Wednesday and Friday

#### Scenario: Deadline
- **WHEN** the user types `周五前交方案`
- **THEN** the task 交方案 has Friday as its deadline and no due date

#### Scenario: Ordinary words
- **WHEN** the user types `早一点出门`
- **THEN** nothing is recognised and the title stays 早一点出门

#### Scenario: Not for others
- **WHEN** Chinese is not among the active languages
- **THEN** the reader is never downloaded and `明天买牛奶` stays text

### Requirement: Keep dates in titles
Settings → Capture → Quick add SHALL offer "Keep dates in titles", off by default, stored on the device with the other quick-add settings and never synced, shown while parsing is on. With it on, a line read with quick-add syntax on that device (quick add, the native quick add, Search's Add as a task, Make tasks, the Android notification's reply, a typed subtask) SHALL keep the words of its recognised due date in the title, as typed, and SHALL still set the due date; every other recognised attribute SHALL leave the title as before (GitHub issue #3432). It changes only how the line is read, so it needs no connection and nothing to converge.

#### Scenario: Date kept
- **WHEN** the setting is on and the user adds "22 December Fix the car p1"
- **THEN** the task "22 December Fix the car" is due on 22 December with priority 1

#### Scenario: Off by default
- **WHEN** the setting was never changed and the user adds "22 December Fix the car"
- **THEN** the task "Fix the car" is due on 22 December

### Requirement: Counts written as words

Wherever quick add reads a count (after "in", in a recurrence phrase, in a reminder phrase), it SHALL also read the numbers two to twelve written as words in the active languages that define them, as the same count. A count word that no unit follows SHALL stay in the title. The web parser and the server's parser SHALL read the same words.

#### Scenario: French in two weeks

- **WHEN** someone with French active types "Appeler le notaire dans deux semaines" on 25 December 2026
- **THEN** the task is titled "Appeler le notaire" and due 8 January 2027

#### Scenario: A count word without a unit

- **WHEN** someone types "Buy two apples"
- **THEN** the title is "Buy two apples" and the task has no date

### Requirement: Vocabularies load with their language
The web app's first load SHALL carry only the English quick-add vocabulary. Every other vocabulary SHALL be loaded on demand, once, when its language is among the active quick-add languages, starting when the app shell opens and whenever the quick-add languages are resolved. While a vocabulary is still loading, a line SHALL be read with the vocabularies already loaded, English always; the language SHALL read from the next line on. Settings SHALL list and keep every language with a vocabulary whether or not it is loaded, and a language's numeric date order SHALL not wait for its vocabulary. The vocabularies SHALL stay available offline once the app is installed.

#### Scenario: Only the languages in use are downloaded
- **WHEN** a person's quick-add languages are Italian and English
- **THEN** the Italian vocabulary is downloaded after the shell opens and no other language's vocabulary is

#### Scenario: Ready by the first line
- **WHEN** the interface language is German and the person opens quick add after the app has loaded
- **THEN** `Zahnarzt morgen um 15 Uhr` is due tomorrow at 15:00

#### Scenario: English while loading
- **WHEN** the German vocabulary has not loaded yet and a line is read
- **THEN** English phrases in the line are recognised and nothing fails

### Requirement: Now at the end of a line
The parser SHALL read a now word (English `now` or `right now`, or its bundled equivalent in each active language) as the current minute on the current calendar day when it is the last word of the title: after it the line SHALL hold only other recognised attributes (a project, labels, a priority, an estimate, a link, an assignee) or nothing. A now word followed by a title word, quoted text or a phrase left as text SHALL stay in the title. The due date SHALL be the calendar day of now, which is the logical today, or the day after it while the wall clock is before the day start; "A time already past today means tomorrow" SHALL NOT move it, and a dialog for one day SHALL NOT move it to that day. A line that also names a date, a time or a recurrence SHALL keep the now word as text. Without a reference time (a caller that passes none) the word SHALL stay in the title. Parsing stays pure and offline: now comes from the device, and the result is the usual floating `{date, time}` due, written and converged like any created task.

#### Scenario: Now at the end
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Call Anna now`
- **THEN** the title is `Call Anna` and the task is due `{date: "2026-10-09", time: "16:05"}`, shown in Today

#### Scenario: Typed in the Inbox
- **WHEN** the user enters `Call Anna now` in the Inbox at 16:05 on 2026-10-09
- **THEN** the task stays in the Inbox and is due today at 16:05, so Today lists it too

#### Scenario: Attributes after it
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Call Anna now #Work p1`
- **THEN** the title is `Call Anna`, in project Work with priority 1, due `{date: "2026-10-09", time: "16:05"}`

#### Scenario: Not at the end
- **WHEN** the user enters `Now playing` or `Call now about the bill`
- **THEN** the title keeps every word and the task has no due date

#### Scenario: With another date or time
- **WHEN** the user enters `Call Anna tomorrow now` or `Call Anna at 5pm now`
- **THEN** the task is due tomorrow, or at 17:00, and `now` stays in the title

#### Scenario: Before the day start
- **WHEN** the day start is 04:00 and it is 01:00 on Saturday 2026-10-10, so the logical today is Friday 2026-10-09, and the user enters `Take pills now`
- **THEN** the task is due `{date: "2026-10-10", time: "01:00"}`

#### Scenario: Another language
- **WHEN** it is 16:05 on 2026-10-09, Italian is active and the user enters `Chiamare Anna adesso`
- **THEN** the title is `Chiamare Anna` and the task is due `{date: "2026-10-09", time: "16:05"}`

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

### Requirement: Dotted time after a date
A dotted time `H.MM` (hours 0 to 23, minutes 00 to 59) directly after a date phrase SHALL set the due time, as `H:MM` does, without an "at" word. Elsewhere a dotted number SHALL keep today's rule: it is a time only after an "at" word or with an hour word, and otherwise stays in the title. The TypeScript parser and the Go port SHALL agree on shared vectors.

#### Scenario: After a date
- **WHEN** it is 10:00 on 2026-10-09 and the user enters `Task XYZ today 17.00`
- **THEN** the title is `Task XYZ` and the task is due `{date: "2026-10-09", time: "17:00"}`

#### Scenario: After tomorrow
- **WHEN** the user enters `Call mum tomorrow 9.30` on 2026-10-09
- **THEN** the title is `Call mum` and the task is due `{date: "2026-10-10", time: "09:30"}`

#### Scenario: A dotted number elsewhere
- **WHEN** the user enters `Buy 2.50 milk` or `Read chapter 4.20 tomorrow`
- **THEN** `2.50` and `4.20` stay in the title, and the second task is due tomorrow without a time

### Requirement: Danish natural-language capture
Quick Add SHALL offer Danish independently of the interface language and retain English as an active fallback. When Danish is active, both web and Go SHALL read Danish date, time, recurrence, reminder and deadline phrases locally.

#### Scenario: Danish date and half-hour
- **WHEN** today is 2026-10-09 and a user types `Ring i morgen kl. halv 4` with Danish active
- **THEN** the title is `Ring` and the task is due on 2026-10-10 at 03:30

#### Scenario: Dotted times and recurrence intervals
- **WHEN** a user types `Mød i morgen kl. 9.30 om aftenen` with Danish active
- **THEN** the title is `Mød` and the task is due tomorrow at 21:30
- **WHEN** a user types `Gør rent hver 2. uge` with Danish active
- **THEN** the title is `Gør rent` and the recurrence is `every 2 weeks`

#### Scenario: Danish recurrence and reminder
- **WHEN** a user types `Ring hver fredag kl. 15 mind mig 30 minutter før` with Danish active
- **THEN** the title is `Ring`, the recurrence is `every friday`, and a reminder is set 30 minutes before the due time

#### Scenario: Danish deadline
- **WHEN** today is 2026-10-09 and a user types `Send rapport senest 12. november` with Danish active
- **THEN** the title is `Send rapport`, the deadline is 2026-11-12, and there is no due date

#### Scenario: Plain title and English fallback
- **WHEN** a user types `Se klippet Halv 4 igen` with Danish active
- **THEN** the title stays as typed and no date is set
- **WHEN** the user types `Ring tomorrow` with Danish active
- **THEN** the title is `Ring` and its due date is tomorrow

### Requirement: A calendar in quick add on the web
While recognition is on, quick add on the web SHALL offer the date picker of "Quick add tools on a phone": in the quick-add palette, editing the **When** row (a click, or Tab on the highlighted row) SHALL open it under the rows; in quick add in a list, a calendar button beside the field SHALL open it under the line. The picker SHALL offer quick dates, a month calendar, times and Clear, SHALL write a picked day (and time) into the line as words the parser reads back as exactly that date, replacing the line's existing due date and any other words of the When field (`someday`, `this week`, `evening`), and SHALL remove that date on Clear, exactly as on the phone. Escape SHALL close the open picker before anything else, keeping the field focused and the quick add open. A click in the picker SHALL keep the focus in the field; its controls SHALL be reachable with the keyboard. Typing a date SHALL keep working as before. The picker writes only the line, so it has no offline or convergence behaviour of its own.

#### Scenario: Pick from the palette
- **WHEN** the user types `Call the plumber` in the quick-add palette, clicks the When row and picks tomorrow
- **THEN** the line reads `Call the plumber tomorrow`, the When row shows tomorrow and the field keeps focus

#### Scenario: Pick from a list
- **WHEN** the user types `Call the plumber` in a list's quick add, opens the calendar beside the field and picks a day three days on
- **THEN** the line ends with that day's words and adding saves the task due that day

#### Scenario: Someday replaced by a day
- **WHEN** the palette's line reads `Call the plumber someday` and the user picks tomorrow from the When row
- **THEN** the line reads `Call the plumber tomorrow` and the task is saved with the title `Call the plumber`

#### Scenario: Escape closes the picker first
- **WHEN** the picker is open in the palette and the user presses Escape
- **THEN** the picker closes, the field keeps focus and the palette stays open

#### Scenario: Recognition off
- **WHEN** recognition is off in the quick-add settings
- **THEN** no calendar button is shown and the When row does not open a picker

### Requirement: A started token nothing is picked for
When a field control of quick add (a field button beside a list's field, a row of the command bar's Add mode, a tool or placeholder chip of the phone's sheet) has started a token at the end of the line, and the line still ends with exactly that bare token, the token SHALL be removed again, leaving the line as it was before the control was used, when the user presses Escape, the field loses focus, another field control is used, or the task is added; the added task SHALL NOT carry the bare token in its title. Escape that removes the token SHALL keep the field focused and the surface around it open. Once anything is typed or picked after the token, or when the user typed the bare token themselves, it SHALL stay. Only the line changes, so the requirement has no offline or convergence behaviour of its own.

#### Scenario: Escape after Project
- **WHEN** the user types `Buy primer` in a list's quick add, clicks Project and presses Escape
- **THEN** the line reads `Buy primer`, the project suggestions are closed and the field keeps focus

#### Scenario: Another field
- **WHEN** the user types `Buy primer`, clicks Project and then Priority
- **THEN** the line reads `Buy primer p` and the priority levels are listed

#### Scenario: Leaving the field
- **WHEN** the user types `Buy primer`, clicks Priority and then clicks elsewhere on the page
- **THEN** the line reads `Buy primer`

#### Scenario: Adding without a pick
- **WHEN** the user types `Buy primer`, clicks Label and presses the add button without picking a label
- **THEN** the task "Buy primer" is added with no label

#### Scenario: A token typed by hand
- **WHEN** the user types `Buy primer #` and presses Escape
- **THEN** the line still reads `Buy primer #`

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

### Requirement: Chinese reminders and Traditional forms
Quick add SHALL read Chinese reminders when `zh` is among the active languages: 提前 followed by an offset and 提醒 (提前1小时提醒, 提前15分钟提醒, 提前半小时提醒, 提前1天提醒), an offset followed by 前提醒 or 前提醒我 (1小时前提醒我), 准时提醒, 到期时提醒 and 到点提醒 as a reminder at the due time, and a moment written either way round (明天9点提醒我, 提醒我明天9点). The recognised words SHALL leave the title, and the reminder SHALL resolve against the due date as in every other language. Traditional Chinese forms of the phrases already read SHALL parse as their Simplified forms do (每週一, 下週五, 12月5號, 後天, 兩個小時後), with the title keeping the user's own characters.

#### Scenario: Reminder before a meeting
- **WHEN** Chinese is active and the user types `明天下午3点开会提前1小时提醒`
- **THEN** the task is titled 开会, is due tomorrow at 15:00, and has a reminder one hour before

#### Scenario: Reminder at a moment
- **WHEN** the user types `买牛奶明天9点提醒我`
- **THEN** the task is titled 买牛奶 with a reminder tomorrow at 09:00

#### Scenario: Traditional repeat
- **WHEN** the user types `每週一買菜`
- **THEN** the task 買菜 repeats every Monday
### Requirement: A reminder time on a date-only due reads as that time

When the quick add line gives a reminder time and the task's due has a date and no time, the reminder chip SHALL read that time ("Remind at 14:00"), with its day when the day is not the due day, and never an offset from the 09:00 anchor. The task page SHALL name such a reminder by the moment it fires. The reminder SHALL still be stored as an offset from 09:00 on the due day, so it fires at the typed time on the due day and keeps that time when the due date moves. A chip's tooltip SHALL open under the chip, never over the line being typed.

#### Scenario: A time on a dated task

- **WHEN** the person types "Call the tax office on 2 Jan 2027 remind me at 14:00"
- **THEN** the reminder chip reads "Remind at 14:00", and the reminder fires at 14:00 on 2 January

#### Scenario: The due moves

- **WHEN** that task's due date moves to 5 January
- **THEN** the reminder fires at 14:00 on 5 January
