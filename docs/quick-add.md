---
title: Quick add syntax
summary: "Every word quick add understands: dates, times, projects, labels, priorities, estimates, multiple languages and voice capture."
audience: user
section: Reference
specs: [natural-language-capture, voice-capture, manual-ordering, task-list-presentation, task-assignment]
screens: [settings/quick-add, settings/voice]
order: 10
---
# Quick add syntax

Type one line in the quick-add box (press `q` in any task view, or click **Add task**, the + after Search at the top of the sidebar) and OpenTodo picks out the do date and time, project, labels, priority and estimate:

```
Meeting with Sarah next Wed at 3pm #work @call p1 +30m
```

creates **Meeting with Sarah**, due next Wednesday at 15:00, in project *Work*, with the label *call*, priority 1, estimated at 30 minutes.

Everything runs in your browser. The parser needs no network, sends nothing anywhere, and gives the same result on every device for the same line, date, languages and projects. The created task stores the resolved date, so other devices never parse the line again.

On a phone, a section's **+** and a board column's **Add a task** open the Add task sheet with that project and section. A different `#project` clears the source section. The sheet keeps its section for successive tasks; closing it clears that context. Desktop controls keep inline entry.

## Preview chips

As you type, each thing OpenTodo recognises shows up as a chip under the input and is tinted in the line itself (underlined in high contrast), and the title preview (`→ Meeting with Sarah`) shows what will be saved. Nothing is hidden: if there is no chip, the text stays in the title. The same line works in the list, the phone's add sheet and the [command bar](#in-the-command-bar)'s Add mode, and gives the same task everywhere. The command bar lists what it understood as one row per field, with the token that sets each one; the phone's sheet shows plain chips, a date button that opens a small calendar, and buttons (priority, label, estimate, project) that start a token for you. Beside a list's add field, the priority, project and label buttons do the same: each starts its token and lists the choices under the button. A priority or project the line already sets has its words selected, and the label button always starts another label. If you pick nothing (you press <kbd>Esc</kbd>, leave the box, use another button or add the task), the started token is taken out of the line again. To pick a day rather than type it, open the calendar: the calendar button beside a list's add field (it opens under the button and stays open while you type in the box; a click or Tab away from the box closes it), the **When** row in the command bar, or the date button on the phone. The picked day goes into the line as words (`tomorrow 17:00`, `Fri 28 Nov`), replacing any date already there, so it works exactly like a typed one.

| To… | Do this |
| --- | --- |
| Keep a word literally ("may" is not May 1st) | Click the `×` on its chip, **or** press Backspace at the end of the line: the first press highlights the last chip, the second dismisses it. The text itself is not changed. |
| Never parse some text | Put it in double quotes: `Watch "Next Friday" tomorrow` → title *Watch Next Friday*, due tomorrow. The quotes are removed from the title; quotes around words that would not be read as anything stay, as in `Fix the "Save" button`. |
| Turn parsing off on this device | Settings → Capture → Quick add → **Parse natural language**. Quick add then saves the line exactly as typed. |
| Add a subtask with a date | Type it in **Add subtask** or **Add task below** as here, with the same chips: `Book hotel tomorrow p1`. It stays in its parent's project. |
| Keep the date in the title | Settings → Capture → Quick add → **Keep dates in titles**: `22 December Fix the car` keeps its whole title and is still due on 22 December. |

A dismissed chip stays dismissed while you keep typing; it comes back only if you edit that word. Backspace highlights a chip only when its text ends the line after a phrase, or after a space following a token or a link; otherwise it deletes a character.

## Long titles and notes

A long title wraps onto more lines as you type, so you can read it back and put the caret anywhere; past five lines the box scrolls. The title is still one line of text: <kbd>Enter</kbd> adds the task. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>⌘</kbd>+<kbd>Enter</kbd> on a Mac) adds it and opens it in the side panel, so you can go on with its labels, notes or attachments; the box is ready for the next one when you come back.

To write the task's [notes](notes-and-subtasks.md#write-notes) while you add it, press <kbd>Shift</kbd>+<kbd>Enter</kbd> in the box (on a phone, tap the notes button in the add sheet's tool row). A **Notes** field opens under the title. Whatever you write there is saved as the task's notes, exactly as typed: a link stays a link, and nothing in the notes is read as a date or a project. <kbd>Enter</kbd> adds the task from the notes too (<kbd>Ctrl</kbd>+<kbd>Enter</kbd> adds and opens it), <kbd>Shift</kbd>+<kbd>Enter</kbd> starts a new line in them, and <kbd>Backspace</kbd> in empty notes closes them. The command bar keeps <kbd>Shift</kbd>+<kbd>Enter</kbd> for adding and opening the task, and the [share screen](capture.md) has its own Description field.

## In the command bar

In the [command bar](search.md#four-modes)'s Add mode (<kbd>Shift</kbd>+<kbd>Q</kbd> anywhere, <kbd>q</kbd> on screens without a quick add, or <kbd>+</kbd> in the box), what quick add understood is a row per field: **When**, **Project**, **Label**, **Priority** and **Estimate**, plus **Assignee**, **Start**, **Deadline**, **Repeats**, **Reminder** and **Time spent** when you type them. Each row shows its value, or how to set it (`#`, `@`, `p1`, `+30m`). Click a row, or move to it with <kbd>↓</kbd> and press <kbd>Tab</kbd>: a set field's words are selected so you can type over them, and an empty field gets its token at the end of the line. The `×` on a row keeps its words as text. <kbd>Enter</kbd> adds the task and keeps the box open for the next one; <kbd>Shift</kbd>+<kbd>Enter</kbd> or <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>Enter</kbd> adds it and opens it.

On a phone, the add sheet shows plain chips for what it understood, then a row of buttons. In Today and Upcoming it shows the day the task goes on as a date chip from the start (today, or tomorrow), and its box says so; type another date to replace it, or tap the chip's × to add that task without a date. The date button opens the quick dates, the month and a few times: a tap writes the date into the line in words (`tomorrow 17:00`, `Fri 28 Nov`), replacing a date the line already has, and **Clear** takes it out again, so the line always shows what will be saved. The priority, label, estimate and project buttons start a token for you, and the notes button opens the notes field. The sheet stays open after you add a task, with the box empty and the keyboard up, so you can type the next one straight away; tap outside it or swipe it down when you are done.

## Tokens (any language)

| Token | Meaning | Examples |
| --- | --- | --- |
| `#name` | Project, including sub-projects. Case-insensitive; spaces, `-` and `_` are ignored. An exact name wins, otherwise a unique prefix; `#Home/Docs` picks *Docs* under *Home*. If nothing matches, or a prefix fits several projects, the token stays in the title and a grey chip says so. | `#work`, `#trav` (Travel), `#sideproject` (Side Project), `#Home/Docs` |
| `@name` | Label, matched ignoring case. A name with no label yet creates one when you press Enter; its chip says *New label* until then. Use as many as you like. | `@call`, `@waiting-for` |
| `&name` | [Assignee](roles-and-assignments.md#assign-tasks), in a shared project: a member of the line's `#project`, or of the project you are adding to. Their first name, whole name (spaces left out) or the part of their email before the `@`, ignoring case and accents; an exact name wins, otherwise a unique prefix. The first `&name` that names someone counts. A name no member has, or any `&name` where nobody can be assigned (the Inbox, Today without a `#project`, a project you haven't shared), links the task to that person of [People](people.md#link-a-task) instead, by first name, whole name or nickname, and the chip reads **With** and their name. A name that fits nobody stays in the title; one that fits several members or several people stays and a grey chip says so. A `&` on its own or inside a word (`R&D`) is always text. | `Take out the bins tomorrow &vanessa`, `&sam #flat`, `&van` |
| `p1`–`p4` | Priority, 1 highest, 4 [no priority](priorities.md#no-priority), the default. Typing `p` after a space lists the four levels with [your names for them](priorities.md); only the number is read. | `p1`, `P3` |
| `+duration` | Estimate in minutes, from 1 minute to 7 days (10080 minutes). Shown on the task row. | `+30`, `+30m`, `+45min`, `+2h`, `+1h30`, `+1.5h` |
| `spent/estimate` | Time already spent and an estimate (see [Time spent](#time-spent)). | `30m/2h`, `1h/1h30`, `45min/2h` |
| a link | An `http` or `https` address becomes a [link attachment](attachments.md#add-a-file-or-a-link) of the task and leaves the title; its chip shows the site. A full stop or comma right after it goes too. Up to five per line; a line that is only a link keeps it as the title. The same works while you edit a title, for a link you type in that edit. | `Review the mockup https://example.com/mockup tomorrow` → *Review the mockup*, due tomorrow, with the link attached |

The same works when you edit a title in the task panel: type ` tomorrow p1` after the title and press <kbd>Enter</kbd>, and the date and priority are set with the title left as it was; only what you typed in this edit is read, and **Undo** takes it back. A time typed alone (` at 9`) on a task due after today keeps its date and time zone and sets only its time; on a task due today, overdue or without a date it means today, or tomorrow once that time has passed. A day word, a date, ` in 2 hours` or a repeat rule moves the date.

Type `#` or `@` and a list of your projects or labels opens under the field, narrowed as you type; arrows move, <kbd>Enter</kbd> or <kbd>Tab</kbd> picks, <kbd>Esc</kbd> closes it. When nothing has that name, the last entry creates it. That entry is never highlighted on its own: reach it with <kbd>↓</kbd> or click it. When it is the only entry, <kbd>Enter</kbd> adds the task and the `#name` stays in the title. `&` lists the members of the shared project the task goes to, then your people, the same way, and never creates anyone.

**Spoken projects and labels.** A dictation app cannot type `#` or `@`, so the words `project` and `label` (or `tag`) work too, at the end of the line: `Buy milk project Home label urgent` goes to *Home* with the label *urgent*, and so does what Wispr Flow or the phone's dictation writes, `Buy milk, project home.`. The name must be an existing project or label, written in full (several words are fine: `project move house`); a new or partial name stays in the title. Only other tokens, dates and times may follow, so `Write the project plan` and `Print the label for the box` keep every word. A `#project` on the same line wins. Other languages: `progetto`/`etichetta`, `Projekt`/`Etikett`, `projet`/`étiquette`, `proyecto`/`etiqueta`, `projeto`/`etiqueta`, `proje`/`etiket`, `projekt`/`etykieta`, `проект`/`метка`, and the others quick add reads.

Without the `+`, `45min` and `2h` also work, except that `2h` is left alone when French, Spanish, Portuguese or Catalan is active, because those languages write times as `15h`.

### Time spent

`Draft the offer 30m/2h` creates the task with a two-hour estimate and one closed [time entry](time-tracking.md) of 30 minutes ending now, in the same step; the preview shows a **Spent 30 min** chip beside the estimate, and the row reads `30m / 2h`. Both parts need a unit (`h`, `m`, `min`), so `Pay rent 30/12` stays a date, and `Réunion 15h` with French active is still a meeting at 15:00. `+30m` remains an estimate only. Units are not translated: the token works the same in all seven languages. Backspace on the chip keeps the text in the title, like every token.

## Dates and times

| Phrase | Resolves to |
| --- | --- |
| `today` (`tod`, `tdy`), `tonight`, `tomorrow` (`tmr`, `tmrw`), `day after tomorrow` | that day |
| `Monday` … `Sunday`, `mon`, `wed.` | the next one **after** today (on a Friday, `fri` means next Friday) |
| `this sat` | same as the bare weekday |
| `next Monday` | same as the bare weekday, unless that day is still in the current week; then the one a week later. Weeks start on your first day of the week (Monday unless you change it). On Friday 9 Oct, `next Wed` is 14 Oct and `next Sat` is 17 Oct (not tomorrow). |
| `second Monday`, `2nd monday`, `last Friday`, `Bins last Wednesday of the month` | that weekday of this month, or of next month once it has passed (`first` … `fourth` and `last`; on Friday 9 Oct, `second Monday` is 12 Oct and `first Monday` is 2 Nov). There is no fifth: `5th Friday` stays as typed. |
| `the 3rd Friday of November`, `first Friday of October 2028` | that weekday of that month, this year or next (today counts); with a year, that year |
| `in 3 days`, `in 2 weeks`, `in a month` | today plus that much (months keep the day, clamped to the month's end) |
| `next week`, `next month` | the first day of next week (Monday unless you start your week on Sunday or Saturday); the 1st of next month |
| `3 Feb`, `Feb 3`, `3rd of February`, `December 25th 2027` | that date; without a year, the next time it comes round (today counts) |
| `May`, `December` (full name alone) | the 1st of that month, but only when the line has no other date: a later date wins (`Collect the invoices from September and send them next Monday at 10am` is due next Monday at 10:00, and *September* stays in the title). Right after `from`, `since`, `of` or `for` (`seit`, `von`, `ab`, `für`; `depuis`, `de`, `du`; `da`, `di`, `del`; `desde`, `de`, `del`; `desde`, `de`, `do`) a month name alone is always text. Abbreviations (`mar`, `jan`) need a day number next to them. |
| `12/11`, `12-11`, `12/11/2027`, `2026-11-03` | numeric dates; see day/month order below |
| `at 3pm`, `3:30 pm`, `16:30`, `at 9`, `noon`, `midnight` | that time today, or tomorrow if it has already passed (your [day start](dates-and-times.md#when-a-day-ends) counts); a date such as `today`, or a deadline of today (`by today`), keeps that day. Without `am`/`pm`, hours are 24-hour (`at 3` is 03:00). |
| `today 17.00`, `tomorrow 9.30`, `at 9.30` | a time written with a dot: right after a date or after `at`. Anywhere else a dotted number stays text (`Buy 2.50 milk`). |
| `15:00-16:30`, `15-16`, `3-4pm`, `3pm-4:30pm`, `9:30–11` | a time range: the start is the do time and the length the [estimate](#tokens-any-language) (`Exam 6:25 pm - 9 PM` is due at 18:25, estimated at 2 h 35 min). A hyphen or an en dash, with or without spaces. `am`/`pm` at the end counts for the start too when it keeps the start first (`3-4pm` is 15:00–16:00, `11-1pm` 11:00–13:00). Two bare hours need the end at 13 or later, or `at` before them, so `3-4 tomatoes` stays text, and a dashed pair that is a date in your date order (`10-12` day first) stays a date. A `+duration` in the line wins over the range's length; a range past midnight (`22:00-02:00`) stays text. |
| `in 3 hours`, `in 20 minutes`, `in 90 min` | that clock time from now, rolling to tomorrow past midnight |
| `now`, `right now` (last word of the title) | today at this minute, from any list, the Inbox included: `Call Anna now #Work` is due today at the current time. Anywhere else in the line it stays text (`Now playing`), and so it does when the line has another date or time. Other languages: `jetzt`, `maintenant`, `adesso`, `ahora`, `agora`, `nu`, `ara`, `teraz`, `сейчас`, `şimdi`, `tagad`. |

Words like `on` and `due` in front of a date are removed with it (`Pay bill on Friday` → *Pay bill*); `by` in front of a date sets the deadline instead (see **Deadlines** below). `last Friday` always means the last Friday of the month, never the one that has passed: in `Review notes from last Friday`, dismiss the chip (or quote the words) to keep them in the title. Bare numbers are never times (`Buy 3 apples` stays as typed): write `at 3`, `3pm` or `15:00`.

**Deadlines.** Put `deadline` right before a date to set the task's [deadline](tasks-and-projects.md#deadlines) instead of its do date: `Send report deadline friday` → *Send report*, no do date, deadline Friday, shown as its own chip with an hourglass. Combine both: `Send report tomorrow deadline friday` is planned for tomorrow and due by Friday. A deadline has no time, so a time right after it stays in the title. Without a date after it the word is just text (`Review deadline policy`).

`by` before a date sets the deadline too: `Install winter tires by March 31` → *Install winter tires*, no do date, deadline 31 March, and `Pay tax tomorrow by friday` is planned for tomorrow with a deadline on Friday. `on` and `due` still set the do date. `by` before a time is a do time (`Call back by 5pm` → today at 17:00), and so is `by` before a date with a time (`Pay tax by friday 5pm` is due Friday at 17:00), since a deadline has no time. A [repeating](recurrence.md) line keeps its rule (`Water plants every monday by friday` repeats every Monday, with a deadline on Friday). German, Italian, Portuguese and Dutch have a `by` word as well; French and Spanish `pour` and `para` mean "for" and still set the do date. Each language has its own words:

| Language | Deadline word | `by` word |
| --- | --- | --- |
| English | `deadline` | `by` |
| German | `Frist`, `Deadline` | `bis` |
| French | `échéance`, `deadline` | |
| Italian | `scadenza` | `entro` |
| Spanish | `fecha límite`, `plazo` | |
| Portuguese | `prazo` | `até` |
| Dutch | `deadline` | `uiterlijk` |
| Polish | `termin`, `deadline` | `do` |
| Russian | `крайний срок`, `дедлайн` | `до`, `к` |
| Swedish | `deadline` | `senast` |
| Danish | `frist:`, `deadline` | `senest` |

**Start.** Put `start` (or `starts`) right before a date to set when the task [starts](tasks-and-projects.md#when-a-task-starts) instead of its do date, with a time after the date for its start time: `Write report start friday 9am` → *Write report*, no do date, starts Friday at 09:00. A time alone starts today (`start at 9am`). It combines with a do date and a deadline (`Essay start monday due friday deadline 20 october`). Without a date or a time after it the word is just text (`Start the car`), and a repeating line's `starting` still gives the rule its first date. `ot add --natural` and routines set the start date; the start time is set from the app's quick add. German `Beginn`, `beginnt`, `Start`; French `début`, `commence`; Spanish `inicio`, `empieza`, `comienza`; Italian `inizio`, `inizia`; Portuguese `início`, `começa`; Dutch `start`, `begint`; Polish `start`, `początek`; Russian `начало`, `старт`; Swedish `start`, `startar`.

**Someday and tonight.** `someday` parks the task in [Someday](tasks-and-projects.md#when-a-task-starts): `Learn to sail someday @hobby` → *Learn to sail*, parked. If the line also has a date, the word stays in the title (`Plan someday trip friday` is due Friday). `tonight` and `this evening` make the task due today and mark it for **This Evening**, a group below the day's tasks in Today; a time still sets the do time (`Call Ana tonight at 8pm`). Before this, `tonight` only meant today; the date is the same, the task now also shows the moon. Each gets its own chip.

| Language | Someday | Tonight |
| --- | --- | --- |
| English | `someday`, `some day` | `tonight`, `this evening` |
| German | `irgendwann` | `heute Abend` |
| French | `un jour` | `ce soir` |
| Italian | `prima o poi` | `stasera` |
| Spanish | `algún día` | `esta noche` |
| Portuguese | `algum dia` | `hoje à noite` |
| Dutch | `ooit` | `vanavond` |
| Polish | `kiedyś` | `dziś wieczorem` |
| Russian | `когда-нибудь` | `сегодня вечером` |
| Swedish | `någon gång`, `nån gång` | `ikväll`, `i kväll` |

**Energy.** With **Energy levels** on ([Set up](method/set-up.md#energy-levels)), `~deep`, `~medium` and `~low`, or any start of them (`~d`, `~me`, `~L`), set the task's energy, in every language and in any letter case: `Draft the strategy #Work ~deep +2h` → *Draft the strategy*, in Work, 2 hours, Deep. The chip reads "Deep energy"; typing `~` suggests them, and on a phone the lightning tool under the line starts one. The last one on the line wins. `~` followed by anything else stays in the title (`Dinner for ~6 people`). The [level you name yourself](method/set-up.md#energy-levels) is `~` and the start of its name, without spaces (`~sickday`, `~si`), or `~minimal`; Deep, Medium and Low win when both fit. With Energy levels off the token is not read.

**Time sectors.** With **Time sectors** on (Settings → Features), a phrase for a period plans the task for that week, month or quarter instead of a date: `Draft the budget this week #Work` → *Draft the budget*, in Work, This week. `next week` and `next month` alone keep their date meaning; say `sometime next week` for the sector. A line that also has a date takes the date and keeps the phrase in the title (`Review this week plan friday` is due Friday), and with the switch off no phrase is read. A deadline stays beside the sector. See [Time sectors](time-sectors.md).

| Language | This week | Next week | This month | Next month | This quarter | Next quarter |
| --- | --- | --- | --- | --- | --- | --- |
| English | `this week` | `sometime next week` | `this month` | `sometime next month` | `this quarter` | `next quarter` |
| German | `diese Woche` | `irgendwann nächste Woche` | `diesen Monat` | `irgendwann nächsten Monat` | `dieses Quartal` | `nächstes Quartal` |
| French | `cette semaine` | `dans le courant de la semaine prochaine` | `ce mois-ci` | `dans le courant du mois prochain` | `ce trimestre` | `le trimestre prochain` |
| Italian | `questa settimana` | `nel corso della prossima settimana` | `questo mese` | `nel corso del prossimo mese` | `questo trimestre` | `il prossimo trimestre` |
| Spanish | `esta semana` | `en algún momento de la próxima semana` | `este mes` | `en algún momento del próximo mes` | `este trimestre` | `el próximo trimestre` |
| Portuguese | `esta semana` | `em algum momento da próxima semana` | `este mês` | `em algum momento do próximo mês` | `este trimestre` | `no próximo trimestre` |
| Dutch | `deze week` | `ergens volgende week` | `deze maand` | `ergens volgende maand` | `dit kwartaal` | `volgend kwartaal` |
| Polish | `w tym tygodniu` | `kiedyś w przyszłym tygodniu` | `w tym miesiącu` | `kiedyś w przyszłym miesiącu` | `w tym kwartale` | `w przyszłym kwartale` |
| Russian | `на этой неделе` | `как-нибудь на следующей неделе` | `в этом месяце` | `как-нибудь в следующем месяце` | `в этом квартале` | `в следующем квартале` |
| Swedish | `denna vecka`, `i veckan` | `någon gång nästa vecka` | `denna månad` | `någon gång nästa månad` | `detta kvartal` | `nästa kvartal` |

Every "this" phrase also has its "sometime" form (`sometime this month`, `irgendwann diese Woche`, …).

**Morning and afternoon.** With [day parts](day-parts.md) on, `this morning` and `this afternoon` make the task due today with that part, and a part word right after a date phrase gives that date the part: `Stretch tomorrow morning` → *Stretch*, due tomorrow, Morning; `Dinner fri evening` → due Friday, This Evening. A part word anywhere else stays in the title (`Morning run tomorrow` keeps *Morning run*), and with day parts off none of these are read. Each gets its own chip.

| Language | This morning, this afternoon | After a date |
| --- | --- | --- |
| English | `this morning`, `this afternoon` | `morning`, `afternoon`, `evening` |
| German | `heute Morgen`, `heute früh`, `heute Vormittag`, `heute Nachmittag` | `früh`, `Vormittag`, `Nachmittag`, `Abend` |
| French | `ce matin`, `cet après-midi` | `matin`, `après-midi`, `soir` |
| Italian | `stamattina`, `stamani`, `questa mattina`, `oggi pomeriggio`, `questo pomeriggio` | `mattina`, `pomeriggio`, `sera` |
| Spanish | `esta mañana`, `esta tarde` | `por la mañana`, `por la tarde`, `por la noche` |
| Portuguese | `esta manhã`, `hoje de manhã`, `esta tarde`, `hoje à tarde` | `de manhã`, `à tarde`, `à noite` |
| Dutch | `vanochtend`, `vanmorgen`, `vanmiddag` | `ochtend`, `middag`, `avond`, `'s ochtends`, `'s middags`, `'s avonds` |
| Polish | `dziś rano`, `dziś po południu` | `rano`, `po południu`, `wieczorem` |
| Russian | `сегодня утром`, `сегодня днём` | `утром`, `днём`, `вечером` |
| Swedish | `i förmiddag`, `i eftermiddag` | `morgon`, `förmiddag`, `bitti`, `eftermiddag`, `kväll` |

When a line has two dates, the first one counts and the second stays in the title. The same goes for a second time, deadline, project, priority or estimate.

**Day/month order.** Numeric dates follow your date format in **Settings → Account → Language and region → Date and time**: day-month reads `12/11` as 12 November, month-day as 11 December. With the date format on System or ISO, they follow your language instead: 11 December when your first language is US English (`en`, `en-US`) and 12 November for every other language, including English outside the US. The date format syncs, so every device reads a line the same way. If one reading is impossible (`25/12`), the other is used. Dotted dates (`12.11.`) are always day.month and only used when the order is day/month. Month first, a dashed date without a year is a range, not a date: `3-4 tomatoes` and `Party 25-12` stay as typed, while `3/4`, `3-4-2027`, `on 3-4`, `by 4-15` and `until 12-31` are dates. The order is your first language's when the date format doesn't set one, so with English first `Verjaardag 3-3` stays text.

**Week start.** `next week` and `next <weekday>` use **Week starts on** in **Settings → Account → Language and region → Date and time**, so they give the same result on all your devices.

## Languages

Vocabulary is bundled for **English, German, French, Italian, Spanish, Portuguese, Dutch, Turkish, Polish, Russian, Latvian, Catalan, Swedish, Danish and Ukrainian**, and **Simplified Chinese** is read without spaces between words: its reader is downloaded only when Chinese is among your languages. The active languages are the [interface language](language.md) when you picked one, then your browser's preferred languages that are bundled, plus English, which is always on; all of them are matched at the same time. With the interface language on **System** the order is your browser's, as before. Settings → Capture → Quick add can override the list on this device. Where two languages read a word differently, the longer phrase wins (Spanish `mar` alone is Tuesday; `mar 3` is March 3rd).

| | Examples |
| --- | --- |
| German | `heute`, `morgen`, `übermorgen`, `am Freitag`, `Mi.`, `nächsten Mittwoch um 15 Uhr`, `in 3 Tagen`, `nächste Woche`, `3. Februar`, `12.11.`, `14:30 Uhr` |
| French | `aujourd'hui`, `demain à 15h`, `après-demain`, `mardi prochain`, `dans 2 semaines`, `semaine prochaine`, `3 février`, `15h30`, `à 15 h 30`, `à 9 heures`, `midi` |
| Italian | `oggi`, `domani alle 15`, `dopodomani`, `lunedì prossimo`, `prossimo sabato`, `tra 3 giorni`, `fra una settimana`, `il 3 febbraio`, `mezzogiorno` |
| Spanish | `hoy`, `mañana a las 15:00`, `pasado mañana`, `el próximo lunes`, `martes que viene`, `en 3 días`, `dentro de 2 semanas`, `3 de febrero` |
| Portuguese | `hoje`, `amanhã às 15h`, `depois de amanhã`, `próxima segunda`, `sábado que vem`, `daqui a 3 dias`, `em 2 semanas`, `3 de fevereiro` |
| Dutch | `vandaag`, `morgen om 15 uur`, `overmorgen`, `op vrijdag`, `volgende woensdag`, `komende vrijdag`, `over 3 dagen`, `volgende week`, `3 maart`, `ma 1 mrt`, `om 15:30`, `om half 4`, `om 8 uur 's avonds` |
| Polish | `dziś`, `jutro o 9:30`, `pojutrze`, `w piątek`, `w środę o 15:00`, `w przyszły poniedziałek`, `za 3 dni`, `za 2 tygodnie`, `12 listopada`, `pon. 2 lis`, `o 17:00` |
| Russian | `сегодня`, `завтра в 15:00`, `послезавтра`, `в пятницу`, `в следующую среду`, `через 3 дня`, `на следующей неделе`, `12 ноября`, `ср. 14 окт`, `в 3 часа дня` |
| Simplified Chinese | `明天下午3点开会`, `后天`, `周五上午9点半`, `下周五`, `这周六`, `3月5日`, `3天后`, `每天`, `每周一三五`, `每个工作日`, `每两周`, `每月15号`, `周五前`, `截止下周五`, `今晚`, `有空的时候`, `提前1小时提醒`, `准时提醒`, `明天9点提醒我` |
| Latvian | `šodien`, `rīt plkst. 15:30`, `parīt`, `pirmdien`, `nākamajā pirmdienā`, `pēc 3 dienām`, `12. novembrī`, `katru pirmdienu`, `katru 2. nedēļu pirmdienā`, `ik pēc 3 dienām`, `līdz pirmdienai`, `atgādini man 30 minūtes pirms` |
| Catalan | `avui`, `demà a les 15:30`, `demà passat`, `el proper dilluns`, `dimarts que ve`, `d’aquí a 3 dies`, `12 de novembre`, `3 d’octubre`, `a les 14 h`, `migdia`, `cada dilluns i dijous`, `cada primer dilluns del mes`, `més endavant`, `recorda-m’ho 30 minuts abans` |
| Swedish | `idag`, `imorgon kl 15`, `i övermorgon`, `på fredag`, `nästa måndag`, `om 3 dagar`, `om en vecka`, `15 mars`, `kl. 9.30`, `kl halv 4`, `varje fredag`, `varannan vecka`, `den 25 varje månad`, `påminn mig 30 min innan` |
| Danish | `i morgen`, `i overmorgen`, `på lørdag`, `om tre dage`, `den 12. november`, `kl. 9.30`, `kl. halv 4`, `hver fredag`, `hver anden uge`, `den 25. hver måned`, `mind mig 30 minutter før`, `senest 12. november` |
| Ukrainian | `сьогодні`, `завтра о 15:30`, `післязавтра`, `позавтра`, `у п’ятницю`, `за три дні`, `через 3 дні`, `за тиждень`, `12 листопада`, `кожні три дні`, `щопонеділка`, `раз на два тижні`, `нагадати за тридцять хвилин до` |

Danish uses day/month order by default (`12/11` is 12 November). For 15:30, write `kl. 15.30` or `kl. halv 4 om eftermiddagen`. Quick add defaults to 03:30 for `kl. halv 4` alone. Short weekdays such as `man` and `man.` need context: `på man` is Monday, but `Det gør man` stays a title. Quote a range like `Køb "3-4" tomater` so it isn't read as 3 April.

In Chinese, `下周五` is Friday of next week and `这周一` stays text once it has passed; an hour from 1 to 6 without `上午` or `下午` is the afternoon (`三点开会` is 15:00); `周五前` makes Friday the deadline. Reminders read the same way (`提前1小时提醒`, `1天前提醒`, `准时提醒`, `明天9点提醒我`), and Traditional forms parse as their Simplified twins (`每週一`, `後天`, `12月5號`).

Ordinal weekdays work in every language, with the ordinal words or a number with its suffix (`2nd`, `2.`, `2º`, `2e`): `am zweiten Montag`, `dritten Freitag im November`, `le 2e lundi de novembre`, `secondo lunedì`, `tercer viernes de noviembre`, `segunda segunda-feira`, `última sexta`. In Portuguese, `segunda` and `quarta` count as *second* and *fourth* only right before a weekday; alone they are Monday and Wednesday.

Accents are optional (`manana`, `nachsten`, `fevrier` work too). Two-letter German abbreviations need their dot (`Mi.`, `Do.`) so ordinary words like *do* and *so* are not mistaken for weekdays. Two-letter Dutch abbreviations (`ma`, `di`, `wo`, `do`, `vr`, `za`, `zo`) count only next to a date: after `op`, `elke` or `volgende`, or before a day and month or a time (`op ma`, `ma 1 mrt`, `ma om 9 uur`), so `Bel ma` stays *Bel ma*. A weekday right before a full date names that date in every language (`Monday, March 3`). Polish and Russian weekdays and months are read in the forms people type: `w środę`, `do piątku`, `12 listopada`; `в среду`, `до пятницы`, `12 ноября`. In Dutch, `half 4` is half past three: `om half 4` is 03:30 and `om half 4 's middags` 15:30; `'s ochtends`, `'s middags`, `'s avonds` and `'s nachts` after a time work like *am* and *pm* (`om 8 uur 's avonds` is 20:00). Swedish works the same way: `kl halv 4` is 03:30, and `på morgonen`, `på kvällen`, `fm` and `em` after a time work like *am* and *pm* (`kl 7 på kvällen` is 19:00). The Swedish abbreviations `mån`, `sön` and `tor` count only next to a date, as the Dutch ones do, since without accents they are the words *man*, *son* and the name *Tor*. Swedish ordinal numbers with a colon (`15:e`) are not read yet: write `den 15`.

## Views and defaults

Quick add, and **Add task** at the top of the sidebar, which opens it, still takes the view's context for anything the line does not set: today in Today, tomorrow in Upcoming, the current project in a project view, the current label in a label view. Anything the line does set wins, so `Plan trip next Monday #travel` typed in Today goes to *Travel* on Monday. Labels add up instead: `@call` typed in the *errand* label view gives the task both labels, so it stays in the view you added it from. A task added in **Someday** is parked, unless the line sets a date (`Read Proust tomorrow` is due tomorrow instead). A line with a start and no do date takes no date from Today or Upcoming: it starts on its own day.

## Where new tasks go

Settings → Capture → Quick add → **Add new tasks** decides where a task added from a list, or shared in from another app, lands: **At the bottom of the list** (the default) or **At the top of the list**. The choice is kept for your account, so all your devices follow it, and it works offline like any change.

It applies to the quick add of a project and the Inbox, to a section's **+** row, to a board column's add row, and to the command bar and the phone's add sheet. With *top*, the task is first in its project, section or column, right under the quick add, so you see it arrive. Lists ordered by date, priority or anything other than manual order keep their order: there the setting only decides which of two equal tasks comes first, so Today and Upcoming look the same either way.

Some adds keep their own place: a subtask goes below its siblings, a task added with <kbd>o</kbd> goes right after the selected task, and duplicates, templates, imports and tasks created through the API, the [CLI](cli.md) or [MCP](mcp.md) are appended (see [Task fields](api.md#task-fields)).

When a new task lands out of sight, at the end of a long list, a short note says where it went, such as *Added to the bottom of Inbox*, with **Show**, which scrolls to the task and selects it.

When the line sends the task to another list, such as another day in Today or another project with `#garden`, the note says where, *Added to Friday* or *Added to Garden*, with **Open**, which opens the task so you can add subtasks or fix it straight away.

From 768 px wide, the quick add stays under the page's title while the list scrolls under it, so you can add a task wherever you are in a long list without scrolling back up. On a phone the floating **+** button does the same, and the quick add scrolls with the list.

On a computer, after a short pause in typing, a list's quick add may offer up to three suggestions at the end of the line under it: the project, label or day that similar open tasks share, and "with" or "waiting for" someone you name. <kbd>Tab</kbd> or a click takes one; nothing is added on its own, and they are worked out on your device. While you type, that line keeps its room, so the list under it does not move.

## Paste a list

Copy a list from a chat, a note or meeting minutes and paste it into an empty quick add. When the text has two or more lines, OpenTodo asks first: *Add 7 tasks, one per line?*, with the first five lines as they will be titled and how many more follow.

- **Add 7 tasks** (or <kbd>Enter</kbd>) creates one task per line, in the pasted order.
- **Paste as one line** puts the lines into the box joined by spaces, as before.
- <kbd>Esc</kbd> closes the question and pastes nothing.

Each line is cleaned first: spaces at either end and blank lines are dropped, and one list marker at the start is removed: `-`, `*`, `+`, `•`, `1.`, `1)`, `a)`, `[ ]`, `[x]`, `- [ ]`, `- [x]`, `☐` and `☑`. A ticked box does not complete the task; it starts open like the others.

With parsing on, each line is read like a line you typed, with the [view's defaults](#views-and-defaults) for what it does not set. Pasting

```
Call Anna tomorrow 10am
Send invoice #Work p1
```

into Today creates *Call Anna*, due tomorrow at 10:00, and *Send invoice*, due today in *Work* with priority 1. A line with only a date, such as `tomorrow`, keeps its text as the title.

All the tasks of one paste are saved together, offline too, and a note says *7 tasks added* with **Undo**, which removes them all in one step. In the Inbox, the note also counts the lines that went elsewhere because they set a date or a project. If one line cannot be saved (in an [encrypted account](e2ee.md), a title too long to encrypt), none of them is, and the question says why.

A paste into a box that already holds text goes in as text: OpenTodo assumes you are in the middle of a line. Up to 100 lines are added at once; for a longer list the question says so and offers [Import](import-export.md) and **Paste as one line**. Pasting works the same in a section's add row, the command bar's Add mode, the phone's add sheet, the [share screen](capture.md) and a calendar day's add dialog. To paste several subtasks, see [Break a task into subtasks](notes-and-subtasks.md#break-a-task-into-subtasks).

## Paste a file

Paste a screenshot or a file while you type a task, and it waits under the line with its name and a remove button (**×**). Adding the task saves it with the file [attached](attachments.md), in one step that **Undo** takes back. Nothing goes into the title; text and [links](#tokens-any-language) paste as before. Several pastes add several files; a [pasted list](#paste-a-list) gives them to its first task.

The [usual limits](attachments.md#limits) apply: a file over the server's size limit or your storage is not taken, and the line says why. Offline, the task and its file appear at once and the file uploads after the next sync. This works in every quick add except the [share screen](capture.md), which lists shared files itself.

## Voice

Quick add can also be dictated. Voice capture is **off by default**, but where the browser can recognise speech quick add shows its microphone: the first press says where your speech goes and asks before anything is heard, and **Turn on** starts listening. You can also switch it on, or off to hide the microphone, per device in **Settings → Capture → Voice capture**; it is not synced, so turning it on for your phone leaves your laptop as it is. Browsers without speech recognition (Firefox, for example) show the switch disabled with an explanation, and quick add has no microphone button there unless you chose your server's speech service.

**Who recognises speech.** By default your browser does, and some browsers send the audio to their vendor. If the server owner connected a [speech service](self-hosting/speech-to-text.md), **Recognition** offers **This server's speech service** too. Each phrase is then recorded in the browser and sent once through your server to that service, which returns the text. Neither keeps the audio or the text. The statement you confirm names the service's host.

With voice capture on, press the microphone button in quick add or `Shift+V` anywhere outside a text field (plain `v` already toggles list and board in a project). Words appear in the box as they are recognised; when you stop talking, press the button again or press `Esc`, the final transcript is inserted at the caret and parsed exactly like typed text, chips included. **Nothing is saved until you press Enter**, so you can correct the line by hand first. To speak several tasks at once, a whole brain dump, use **Talk it into tasks** in the command palette instead: the [assistant](assistant-capture.md) turns it into a batch of tasks to review.

Spoken forms of the tokens are turned into their typed forms first, in the active quick-add languages (English is always on). Ukrainian examples: `завтра о дев’ятій тридцять`, `за три дні`, `пріоритет три`, `хештег робота`. Actual speech recognition depends on the selected browser or configured server engine:


| Said | Becomes |
| --- | --- |
| "renew insurance hashtag home priority two" | `renew insurance #home p2` |
| "standup at nine thirty am" | `standup at 9:30am` |
| "call the dentist tomorrow at nine" | `call the dentist tomorrow at 9` |
| "label errands buy stamps" | `@errands buy stamps` |
| "phone mum at call" (an existing label *call*) | `phone mum @call` |
| "plan move project home office" (an existing project) | `plan move #homeoffice` |
| "write report for thirty minutes", "one hour and fifteen minutes" | `write report +30m`, `+75m` |
| "ping Ana in two hours" | `ping Ana in 2 hours` |
| "um neun Uhr dreißig", "alle nove", "a las diez", "à neuf heures", "às onze" | `um 9:30`, `alle 9`, `a las 10`, `à 9 heures`, `às 11` |

A line you dictate to Siri or on the Apple Watch is read the same way, and a request at its start is dropped: "remind me to call Marco tomorrow at nine" adds **call Marco**, due tomorrow at 9:00 (also *ricordami di*, *erinnere mich daran*, *rappelle-moi de*, *recuérdame que*, *lembra-me de*); "remind me at 9" stays a reminder. A line you type keeps every word.

Trigger words per language: *hashtag* (all), *project / Projekt / projet / progetto / proyecto / projeto* (only before an existing project's name), *label / Etikett / étiquette / etichetta / etiqueta*, and *priority / Priorität / priorité / priorità / prioridad / prioridade* followed by one to four. Numbers are only converted next to a time, priority or duration cue, so "buy two apples" stays as it is.

The recognition language follows your first quick-add language, so the interface language when you picked one (with your browser's region, for example `en-GB`), and can be changed in Settings. If the browser cannot recognise that language, OpenTodo says so once and listens in the browser's default language.

If the microphone is blocked, a message explains how to allow it in the browser's site settings and the button stays there to retry. In the [Android app](android-app.md#voice-input) the phone asks the first time, and a refusal is changed in the app's settings. When nothing is said, listening just stops. When recognition is unavailable (for example offline, in a browser that needs its vendor's service), quick add says "Voice capture is unavailable right now" and typing works as usual. Text already in the box is never cleared.

### Privacy

Before voice capture can be switched on, Settings shows this statement and waits for you to confirm:

- Speech is recognised by your browser, not by OpenTodo.
- Depending on the browser, your audio may be sent to the browser vendor's speech service (for example Google for Chrome, Apple for Safari) and handled under their privacy policy.
- OpenTodo asks the browser to recognise speech on this device when it offers that choice.
- Your OpenTodo server never receives audio or transcripts. Only the task you save with Enter is stored and synced, like a typed one.
- The microphone is used only while you dictate; the browser asks for permission the first time.

OpenTodo's code never records, stores or sends audio: the Web Speech API hands it text. On-device recognition is requested whenever the browser reports it available for the language (Chromium's `processLocally`); OpenTodo never asks the browser to download a speech model. The browser asks for microphone permission on your first dictation, not when you switch the setting on.

## Repeat and remind

A rule and reminders can be typed in the same line. Each gets its own chip and is removed from the title.

| English | Deutsch | Français | Italiano | Español | Português | Nederlands | Polski | Русский |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `every Monday` | `jeden Montag` | `tous les lundis` | `ogni lunedì` | `cada lunes` | `toda segunda-feira` | `elke maandag` | `co poniedziałek` | `каждый понедельник`, `по понедельникам` |
| `every 3 days after completion` | `alle 3 Tage nach Erledigung` | `tous les 3 jours après achèvement` | `ogni 3 giorni dopo il completamento` | `cada 3 días después de completar` | `todo 3 dias após a conclusão` | `elke 3 dagen na voltooiing` | `co 3 dni po ukończeniu` | `каждые 3 дня после выполнения` |
| `daily`, `weekly`, `monthly`, `yearly` | `täglich`, `wöchentlich`, `monatlich`, `jährlich` | `quotidiennement`, `hebdomadairement`, `mensuellement`, `annuellement` | `quotidianamente`, `settimanalmente`, `mensilmente`, `annualmente` | `diariamente`, `semanalmente`, `mensualmente`, `anualmente` | `diariamente`, `semanalmente`, `mensalmente`, `anualmente` | `dagelijks`, `wekelijks`, `maandelijks`, `jaarlijks` | `codziennie`, `cotygodniowo`, `comiesięcznie`, `corocznie` | `ежедневно`, `еженедельно`, `ежемесячно`, `ежегодно` |
| `every other Friday`, `every other week` | `jeden zweiten Freitag`, `jede zweite Woche`, `alle zwei Tage` | `un vendredi sur deux`, `une semaine sur deux`, `tous les deux jours` | `ogni due venerdì`, `ogni due settimane`, `a settimane alterne` | `cada dos viernes`, `cada dos semanas` | `a cada duas sextas`, `a cada duas semanas` | `om de vrijdag`, `om de week`, `tweewekelijks` | `co drugi piątek`, `co drugi tydzień` | `каждую вторую пятницу`, `каждые две недели` |
| `every 2 weeks on Saturday` | `alle 2 Wochen am Samstag` | `toutes les 2 semaines le samedi` | `ogni 2 settimane il sabato` | `cada 2 semanas los sábados` | `cada 2 semanas aos sábados` | `elke 2 weken op zaterdag` | `co 2 tygodnie w sobotę` | `каждые 2 недели по субботам` |
| `and repeat every Monday`, `and then every Monday` | `und dann jeden Montag`, `wiederholen jeden Montag` | `et répéter tous les lundis`, `puis tous les lundis` | `e poi ogni lunedì`, `ripeti ogni lunedì` | `y repetir cada lunes`, `luego cada lunes` | `e repetir toda segunda-feira`, `depois toda segunda-feira` | `en dan elke maandag`, `herhaal elke maandag` | `i powtarzaj co poniedziałek` | `и повторять каждый понедельник`, `и затем каждый понедельник` |
| `every day starting tomorrow`, `every Monday from 16 Nov` | `jeden Tag ab morgen` | `tous les jours à partir de demain` | `ogni giorno a partire da domani`, `da domani` | `cada día a partir de mañana`, `desde mañana` | `todo dia a partir de amanhã`, `desde amanhã` | `elke dag vanaf morgen` | `codziennie od jutra`, `co poniedziałek od 16 listopada` | `ежедневно начиная с завтра`, `каждый понедельник с 16 ноября` |
| `remind me 30 min before` | `erinnere mich 30 Minuten vorher` | `rappelle-moi 30 min avant` | `ricordamelo 30 minuti prima` | `recuérdame 30 minutos antes` | `lembre-me 30 minutos antes` | `herinner me 30 minuten van tevoren` | `przypomnij mi 30 minut wcześniej` | `напомнить 30 минут заранее` |
| `remind me at 9` | `erinnere mich um 9 Uhr` | `rappelle-moi à 9h` | `ricordamelo alle 9` | `recuérdame a las 9` | `lembre-me às 9` | `herinner me om 9 uur` | `przypomnij mi o 9` | `напомнить в 9:00` |
| `remind me at due time` | `erinnere mich zur fälligkeit` | `rappelle-moi à l'échéance` | `ricordamelo alla scadenza` | `recuérdame a la hora` | `lembre-me na hora` | `herinner me op de vervaldatum` | `przypomnij mi kiedy przyjdzie czas` | `напомнить в срок` |

Rules cover the whole [rule grammar](recurrence.md): weekday lists (`every mon, wed and fri`), `every weekday`, `every 15th`, `every 2nd Tuesday`, `every last Friday`, `every last day`, `every first weekday` (`jeden ersten Werktag`, `chaque premier jour ouvré`, `ogni primo giorno feriale`, `cada primer día laborable`, `todo primeiro dia útil`; in Dutch also `elke werkdag` and `op werkdagen` for every weekday, in Polish `co dzień roboczy`), with `after completion`, `until 31 Dec` or `for 10 times` at the end. The stored rule is always the English canonical form, whatever language you typed. A phrase the grammar cannot express, such as `every 3 hours`, stays in the title; only the first rule of a line counts. `last Friday of every month` and `last day of every month` repeat without `every` in front, while `last Friday of the month` is one date. After a monthly rule, `of the month` is accepted and changes nothing (`every 2nd monday of the month`, `jeden zweiten Montag im Monat`, `tous les 2e lundis du mois`, `ogni secondo lunedì del mese`, `cada segundo lunes del mes`, `toda segunda segunda-feira do mês` are all `every 2nd monday`). An ordinal number before a unit is an interval: `every 2nd week` (`jede 2. Woche`, `elke 2e week`) is `every 2 weeks`, while `every 2nd` alone and `every 2nd day of the month` are the 2nd of each month. A bare number before a weekday is a count, not an ordinal: `every 2 Mondays` (`alle 2 Montage`, `cada 2 lunes`) is not a rule and stays as typed, with no date.

**Every other.** `every other day`, `week`, `month` or `year` repeats every 2 of them. `every other Friday` is the same as typing `every 2 weeks on Friday`: the series stays on Fridays whatever date the task starts on. When the task is due on a Friday, the rule is stored as `every 2 weeks`, which means the same and which [older devices](recurrence.md#rules-older-devices-read) read; otherwise it is stored as `every 2 weeks on friday`. In German, `jeden zweiten Freitag` is every other Friday, while `jeden zweiten Freitag im Monat` stays the second Friday of each month; in the other languages `every second Friday` (`ogni secondo venerdì`, `cada segundo viernes`) is the second Friday of the month.

**First date.** Without a date in the line, the task is due on the rule's first occurrence from today, and the rule chip shows it (`every monday · Mon 12 Oct`). With a date (`Invoice every month 3 Nov at 10:00`) that date starts the series; a time becomes the series' time. The date counts even when it is not on the rule's weekday: `take the bins out today and repeat every other Saturday`, typed on a Wednesday, is due today with the rule `every 2 weeks on saturday`, and completing it moves it to Saturday, then every other Saturday after that; typed on a Saturday, it is due today with the rule `every 2 weeks`. A start phrase next to the rule (`starting today`, `starting tomorrow`, `starting 16 Nov`, `from Monday`, `ab heute`, `à partir de demain`, `a partir de mañana`, `a partire da domani`, `a partir de amanhã`) instead makes the task due on the rule's first date on or after it: `every other Saturday starting today`, typed on a Wednesday, is due this Saturday. The view's own default date never replaces the rule's date.

**Connectors.** `and repeat`, `repeat`, `repeating`, `and then`, `then` or `and` directly before a rule leave the title with it (`und dann`, `wiederholen`; `et répéter`, `puis`; `y repetir`, `luego`; `e poi`, `ripeti`; `e repetir`, `depois`). Without a rule after them they stay: `Repeat the test` is just a title, and so is `Work from home` or `Call mom starting tomorrow` without a rule next to the start word.

**Reminders.** `remind me` followed by an offset (`30 min before`, `1 hour after`, `2 days before`), a due-time phrase (`at due time`: the reminder fires at the do time itself) or a moment (`at 9`, `tomorrow at 9`, `20 Oct at 9`). Several reminders per line are fine. A moment on a task with a do date becomes a reminder relative to it, counting a date-only due as 09:00 (`Pay rent 3 Nov remind me at 8` reminds an hour before), so it moves with the task and repeats with the series. On a task without a do date a moment is a one-off reminder at that time (tomorrow if the time has passed today), and an offset waits until the task gets a do date (its chip says *needs a do date*). `remind me` alone, or in quotes, stays in the title. The task, its rule and its reminders are saved together, offline too. To set one without typing, tap the bell after the date button (the phone's add sheet, beside a list's add field, the Android and iOS sheets): **At the do time**, **15 min**, **1 hour** or **1 day before** while the line has a date, **Tomorrow 09:00**, or **Custom…**, which writes `remind me` for you to finish. The pick goes into the line as words in its language, like a typed reminder.

## Not understood

An unknown `#name` stays in the title unless you pick **Create project** from the list. The server and the REST API do not parse lines; the [`ot` CLI](cli.md) does with `ot add --natural`, `&name` included (among the members of the line's `#project` or of `--project`; People only in the app). A title edit in the task panel does not read `&name`: use **Assignee** there. Some ideas are listed under [future ideas](../ROADMAP.md#future-ideas).

## Data

Estimates are stored in the additive task field `estimate_minutes` (integer 1–10080 or null; see [api.md](api.md) and [sync.md](sync.md)). `@name` tokens are stored as label ids in the task's `labels` list, never as names; a new label is written as its own operation before the task, so both sync together and work offline.
