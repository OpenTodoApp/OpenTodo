---
title: Markdown vault
summary: Keep a folder of Markdown files in two-way sync with your account, readable by Obsidian Tasks and Dataview or by SilverBullet, plus your notes and TaskNotes task notes, with ot vault.
audience: developer
section: Integrations
specs: [cli-client, markdown-vault]
screens: []
order: 25
---
# Markdown vault

`ot vault` keeps a folder of Markdown files in two-way sync with your account, one file per project, one Obsidian Tasks line per task and one file per note. Every edit becomes an ordinary change on your other devices, and theirs reach the files.

```bash
ot vault init ~/Notes/Tasks     # new or empty folder; --adopt accepts .md files
ot vault sync ~/Notes/Tasks     # --dry-run plans; --read-only pushes nothing; --take-over (below)
ot vault status ~/Notes/Tasks   # changed and conflict files, offline
ot vault watch ~/Notes/Tasks    # keep syncing until Ctrl+C; --quiet 5s waits longer after a save
ot vault tasknotes <folder>     # also sync a TaskNotes folder (see below)
ot vault notes on|off           # sync your notes in Notes/ (on for new vaults)
```

`watch` syncs when the app changes (over the live channel) and when a file is saved. A file that changed since the last sync is read only once it has held still for a second (`--quiet` sets how long), also when the app's change arrives meanwhile, so a save in progress is never read half written. Every sync reads a file again right before writing or removing it: a file saved while the sync ran is left as saved (the output says "skipped … it was saved while the sync ran"), and the next sync merges that save with what changed in the app meanwhile. A new line in it still gets its `🆔`, so its task isn't created twice.

It needs a `full` token, and it is the one part of `ot` that keeps data locally: the files and `.opentodo/state.json`.

The [Obsidian plugin](obsidian.md#sync-a-folder) syncs a folder with the same rules and files, on a phone too, so a folder can move between it and `ot vault`. It also sends single lines from daily and meeting notes, with the same grammar, linking each task back to its note.

## The files

`Inbox.md` holds tasks without a project; each project is `<name>.md`, or the folder note `<name>/<name>.md` beside its sub-projects. Renaming a file renames the project, moving it into a folder nests it, a new `.md` file is a new project. A deleted file is written again. A file that loses its front matter, whose `opentodo-id` is damaged, or that you empty, stays its project's file and gets the front matter back. A file read empty, or cut short of what the last sync wrote with task lines missing, is taken for a save in progress and left alone for up to five minutes. So the tasks of a file you empty, or of task lines you delete at its end, go once it has stayed that way for five minutes.

<!-- fixture: Home.md -->
```markdown
---
opentodo-id: p-home
opentodo-color: "#22c55e"
opentodo-icon: house
aliases: [flat]
---

Things for the flat. The task lines sync with OpenTodo; this paragraph stays here.

- [ ] Book the plumber 📅 2026-10-25 [time:: 09:00] [deadline:: 2026-10-30] [estimate:: 45m] ⏫ #errands ⛔ t-home2 🆔 t-home1
- [ ] Fix the boiler 🔺 [origin:: https://github.com/acme/flat/issues/7] [tracked:: 1h20m] 🆔 t-home2
  Call before 9.

  * [ ] find the manual
  - [ ] Order the part 🛫 2026-10-22 🆔 t-home3
- [ ] Pay rent 📅 2026-11-01 🔁 every month #bills 🆔 t-home4
- [x] Return the drill ✅ 2026-10-19 🆔 t-home5

## Ideas

- a new lamp
- paint the hall

## Weekend

- [ ] Clean the windows [someday:: true] [evening:: true] [energy:: low] 🆔 t-home6
- [ ] Stretch 📅 2026-10-25 [daypart:: morning] 🆔 t-home7
- [ ] Lisbon trip 📅 2026-11-05 🛫 2026-11-03 [span:: true] 🆔 t-home8
- [ ] Sort the photos [sector:: 2026-11] 🆔 t-home9
```

| Field | Meaning |
| --- | --- |
| `📅` `[time:: ]` `[tz:: ]` | do-on date, time, zone |
| `🛫` `[someday:: true]` `[deadline:: ]` | start, Someday, deadline |
| `[estimate:: 45m]` `[evening:: true]` | estimate, This Evening |
| `[span:: true]` | a multi-day task, drawn from its `🛫` date to its `📅` date; written after `[evening:: true]`, read anywhere on the line. `[span:: false]` or removing it clears it. Another value is reported and changes nothing |
| `[daypart:: morning]` `[daypart:: afternoon]` | the part of the day; never beside `[evening:: true]`, which wins when both are there. Another value is reported and changes nothing |
| `[energy:: deep]` `[energy:: medium]` `[energy:: low]` `[energy:: minimal]` | the energy the task asks for, read in any letter case and written in lower case; removing it clears the energy. Another value is reported and changes nothing |
| `[sector:: 2026-W44]` `[sector:: 2026-11]` `[sector:: 2026-Q4]` | the [time sector](time-sectors.md): the week, month or quarter the task is planned for without a date; written after `[evening:: true]`, read anywhere on the line, letters in any case. Removing it clears the sector. A value that is not a period is reported for the file and line and changes nothing |
| `🔺` `⏫` `🔼` | priority 1–3 (`🔽` `⏬` read as 4) |
| `🔁` | repeat rule (`when done`: after completion) |
| `#tag` `⛔` `✅` `🆔` | label, blocked by, done date, id |
| `- [-]` `❌` | Won't do: a task closed without being done, with the date it was closed. On a repeating line, `- [-]` skips the current occurrence and moves the line to the next date |
| `[origin:: ]` `[location:: ]` `[tracked:: ]` `[field:Name:: ]` | read-only; a task from an Obsidian note carries its `obsidian://open?…` link as `[origin:: ]`, which Obsidian shows as a link back to that note |

A line without `🆔` creates a task. Indented lines are subtasks, other indented text the note. A `##` heading over task lines is a section. Unknown text (`⏳`, `[[links]]`) and prose stay.

A repeating task is one line at its current do-on date. Ticking it completes that occurrence and moves the line to the next date that has no [occurrence record](recurrence.md#one-occurrence-alone): a skipped, moved or early-done date is jumped over, as in the app. An occurrence moved or edited alone in the app is an ordinary line of its own, without `🔁` (`- [ ] Study 📅 2026-10-15 [time:: 18:00] 🆔 …`); ticking it completes that occurrence alone and leaves the repeating line as it is, and changing its `📅` moves it without changing which occurrence it stands for. Done and skipped occurrences are not added to the files. A task changed from one date on in the app ([This and following](recurrence.md#this-and-following)) is two repeating lines: the old one with `until` in its rule (`🔁 every weekday until 2026-10-13`) and the one that continues it with its own rule; both read back as they are, and the link between them is kept.

A [sequential project or an area](project-flows.md) has `opentodo-flow: sequential` or `opentodo-flow: area` in its frontmatter; a parallel project has no key. Change the key to change the project's flow. A value the vault doesn't know stays in the file and isn't synced. A section's flow isn't in the file.

A project [in maintenance](review-intervals.md#maintenance) has `opentodo-status: maintenance` in its frontmatter; an active project has no key. Add the key to put the project in maintenance, remove it to end maintenance. A value the vault doesn't know stays in the file and isn't synced. How often you review a project is not in the file.

## In Obsidian

Make the vault a sub-folder of your Obsidian vault and install Tasks. With Dataview:

```dataview
TASK FROM "Tasks" WHERE !completed AND deadline <= date(today) + dur(7 days)
```

## In SilverBullet

For a [SilverBullet](https://silverbullet.md) space, make the vault a folder of the space in the SilverBullet format:

```bash
ot vault init ~/space/Tasks --format silverbullet
ot vault watch ~/space/Tasks       # waits 10 s after the last save; --quiet changes it
```

Lines use SilverBullet attributes, so you can query them, and the id is the last one:

```markdown
* [ ] Submit statistics #work [due: "2026-12-21"] [time: "09:00"] [priority: 1] [ot: "t-work1"]
- [DOING] Write the report [[Statistics/Script]] [estimate: "2h"] [ot: "t-work2"]
- [x] Book the room [completed: "2026-12-18"] [ot: "t-work3"]
```

- **Fields** are the ones in the table above, as attributes: `due`, `time`, `tz`, `start`, `someday`, `deadline`, `estimate`, `evening`, `daypart`, `span`, `energy`, `sector`, `priority` (1 to 3), `repeat`, `blocked`, `created`, `completed` (the done date: `done` is SilverBullet's own) and the read-only `origin`, `location`, `tracked`, `field:Name`. Type them with one colon or two, with or without quotes; the vault writes dates and text in quotes.
- **States:** `-` and `*` lines are tasks and keep their bullet. `[x]` is done (a task closed as Won't do is written `[x]` too); another state such as `[DOING]` is an open task and stays while it is open. Completed in the app, the line becomes `[x]`.
- **Pages:** a project with sub-projects stays `Work.md`, its sub-projects in `Work/`, so links to it keep working. A new page in `Work/` is a sub-project of Work. `Library/` is never read.
- **While you type:** `* [ ]` with nothing after it is not a task yet, and `watch` reads a page only once it has not been saved for 10 seconds.

Other attributes, `[[links]]` and `[priority: high]` stay on the line as you wrote them. The format is chosen when the vault is made. A SilverBullet vault can't link a TaskNotes folder, and the Obsidian plugin and older versions of `ot` refuse it.

### Tagged lines on any page

To catch tasks you write anywhere in your space, in a journal page or the notes of a meeting, make the whole space a vault too. Only lines tagged `#ot` become tasks:

```bash
ot vault init ~/space --whole --format silverbullet    # --tag todo for another tag
ot vault watch ~/space
```

```markdown
# 2026-12-29

Talked to Anna about the launch.

- [ ] Buy milk
- [ ] Call Anna back #ot [due: "2026-12-30"] [ot: "t-call1"]
- [ ] Send the offer #ot [project: "Work"] [ot: "t-offer"]
```

- **Only tagged lines:** `Buy milk` stays yours: untagged checkboxes, prose, headings, code and quotes are never read or changed. A tagged line gets its `[ot: "…"]` and syncs both ways, dates and completion included.
- **Project:** a new tagged line's task goes to the Inbox, or to the project its `[project: "Work"]` names; a line that names none leaves its task where it is. Folders are not projects. Moving the task in the app adds `[project: "…"]` to its line.
- **Templates** (pages tagged `meta/template`) are never read, so pages made from them don't copy a task.
- **Origin:** the task shows the page it came from, "Imported from SilverBullet".
- **Tasks made in the app** don't go into your pages: they appear in your vault folder (`~/space/Tasks` above), which the space leaves to its own sync. A captured task appears there too.
- **Taking a line out:** deleting a tagged line, or its tag, moves the task to the Trash; a task deleted in the app loses its line, and nothing else of the page. Each page is copied to `.opentodo/backup/` before its first change, and a sync that would trash more than 20 tasks stops until `ot vault sync --allow-trash`.

Older versions of `ot` refuse the space.

## A whole Obsidian vault

To keep the task lines you already have across your whole Obsidian vault in sync, where they are, make the vault itself a whole vault:

```bash
ot vault init ~/Notes --whole
ot vault sync ~/Notes --dry-run   # what the next sync would do
```

The [Obsidian plugin](obsidian.md#sync-the-whole-vault) does the same with **The whole vault** in Folder sync.

- **Folders are projects.** `Work/Acme/Meeting.md` holds tasks of the project Acme inside Work. A folder uses a project of the same name that already exists in the same place, or gets a new one; a folder without task lines makes none. Notes at the top of the vault hold Inbox tasks. A line with `[project:: Home]` (a name, or a path such as `Work/Acme`) belongs to that project wherever its note is. A note whose properties say `project: Clients/Acme` puts all its lines that name no project there, and its folder does not become a project for it.
- **Only task lines change.** A new `- [ ]` line gets `🆔 <id>` at its end. A line whose task changed in the app is written again from the app, and keeps its indentation. Nothing else in a note changes: no front matter, no note created, moved, renamed or removed. Each note is copied to `.opentodo/backup/` before its first change.
- **A line changes only when its task changed in the app.** A line the app cannot fully read (Tasks dependencies, a created date, a date that does not exist) keeps every word until then, and keeps those when it is printed again; a block id (`^id`) stays at its end.
- **A line's own fields sync.** Title, done, dates, priority, repeat, tags and the other fields of a line go both ways. The text under a line, its heading and, once it is a task, its nesting stay the note's own.
- **Tasks made in the app** go to `OpenTodo.md` in their project's folder, or at the top of the vault. A task moved to another project in the app keeps its line, which gets `[project:: …]`. Moving a note to another folder moves its tasks.
- **Not read:** hidden folders, your templates folder (Templates and Templater), files Obsidian excludes, code blocks and quotes. With the Tasks plugin's global filter (for example `#task`), only lines that have it are tasks; it stays on the line and is not a label.
- **Removed lines** trash their tasks on the next sync; a removed line of a completed task only leaves the note. A deleted note counts as its lines removed, and a line that comes back (the note restored, a code block closed) brings its task back from the Trash.
- **Tasks deleted in the app** lose their line, and nothing else of the note changes. A line you edited meanwhile is kept in `.opentodo/conflicts/<note>`. A task restored from the Trash goes to `OpenTodo.md`.
- **Lines sent with Send line** (they end with `[opentodo:: <link>]`) keep the task they made: the first sync gives them its `🆔` and writes them as the app has the task, with `[project:: …]` when it lives elsewhere. A line you ticked in the note completes the task. A second line linking the same task becomes a new task.
- **More than 20 at once:** a sync that would trash more than 20 tasks, or take out more than 20 lines, stops and changes nothing; run `ot vault sync --allow-trash` if that is what you meant.

A copied note's lines become new tasks. When a line and its task both changed, the app's version is written and the line as it was is kept in `.opentodo/conflicts/<note>`. A whole vault syncs no `Notes/` folder and no TaskNotes folder. A note over 1 MB or with more than 5,000 task lines is skipped with a warning. A renamed folder makes a new project.

## Notes

Each note is one file in `Notes/`, named after its title ("Untitled note" without one, `Packing 2.md` for a second "Packing"). The front matter holds `opentodo-id`, the project as a link to its file and the labels as `tags`; the rest is the note's text. Other keys you add stay as written.

<!-- fixture: Notes/Packing.md -->
```markdown
---
opentodo-id: n-packing
project: "[[Home]]"
tags: [errands, family]
---
Check the [Ferry times](Ferry.md) first.

- Socks
- Charger
- Passport
```

Renaming a file renames the note, editing `project` or `tags` moves or relabels it, and a new `.md` file in `Notes/` is a new note. A link to another note or a project is written as a link to its file, so it opens in Obsidian, and reads back as the app's link. Text changed on both sides merges line by line; when both changed the same lines, the note keeps the app's text and the file's goes to `<title>.conflict.md`. A deleted file trashes the note, unless it changed in the app since the last sync: then the file is written again. A note you can only view is written, and edits to its file are not sent.

A vault made by an earlier version of `ot` writes no notes until `ot vault notes on`; `off` leaves the files where they are and stops syncing them. A top-level project with sub-projects named "Notes" gets the folder `Notes 2/`.

## Merging

| Since the last sync | Result |
| --- | --- |
| Changed in the file or the app | the change reaches the other side |
| Same field changed on both | the app wins; the line goes to `<file>.conflict.md` |
| Line removed, task unchanged | task trashed |
| Line removed, task changed | line written back |
| Project archived | file removed, or renamed `.conflict.md` if edited |

## One syncing device

A folder has one syncing device at a time. `.opentodo/state.json` names the installation that syncs it (`owner`: `ot` on a machine, by host name, or the Obsidian plugin on a device) and until when (`lease_until`, five minutes after its last sync; `watch` renews it on every cycle). When Obsidian Sync, iCloud or git copies the folder to other machines, only the owner talks to the server; elsewhere `ot vault sync` and `watch` stop before any request with exit code 2 and the error `vault_owned`, naming the owner. Edits made there reach the server through the copy and the owner's next sync.

When the owner is gone for good, `ot vault sync --take-over` (or `watch --take-over`) makes this machine the owner: a new vault device and a first sync that compares every line with the server. A line that differs keeps the server's values and goes to `<file>.conflict.md`, a line without an id becomes a task, nothing is trashed or created twice. A state file written before this rule has no owner; the first machine that syncs it becomes the owner.

## TaskNotes

If you keep bigger tasks as notes with the Obsidian plugin [TaskNotes](https://github.com/callumalpass/tasknotes), link its folder to the vault. Each task note becomes one OpenTodo task, so it shows in Today, the calendar and your reminders, and simple tasks can stay as lines.

```bash
ot vault tasknotes ~/Notes/TaskNotes/Tasks   # in the vault folder, or --vault ~/Notes/Tasks
ot vault sync
ot vault tasknotes --off                      # unlink; the notes keep their ids
```

Use a folder next to the vault folder. A folder inside it needs `--inside`, and then every machine that syncs the vault needs this version of `ot`: older ones read the notes as project files. The vault reads your TaskNotes settings (`.obsidian/plugins/tasknotes/data.json`, found above the folder) on every sync: renamed fields, your statuses and which count as done, your priorities and the task tag or property. Without that file it uses TaskNotes' defaults and says so.

A note is matched to its task by `opentodo-id` in its frontmatter, a key TaskNotes leaves alone. A task note without it creates a task and gets the key, and nothing else in the note changes. Only the keys whose value changed are rewritten; key order, comments and keys the vault doesn't know stay byte for byte.

<!-- fixture: ../tasknotes/notes/Call-the-plumber.md -->
```markdown
---
title: Call the plumber
status: in-progress
priority: high
scheduled: 2026-11-03T09:30
due: 2026-11-06
timeEstimate: 30
recurrence: DTSTART:20261103;FREQ=MONTHLY;BYMONTHDAY=3
projects:
  - "[[Home]]"
contexts:
  - phone
tags:
  - task
  - errands
timeEntries:
  - startTime: 2026-10-27T08:00:00.000Z
    endTime: 2026-10-27T08:20:00.000Z
    description: First call
complete_instances:
  - 2026-10-03
dateCreated: 2026-10-01T09:00:00.000+02:00
dateModified: 2026-10-27T10:20:00.000+01:00
opentodo-id: t-plumber
---

Ask about the boiler too.
```

| TaskNotes field (default name) | OpenTodo |
| --- | --- |
| `title` (or the file name) | title |
| `status` | done when it is a status TaskNotes counts as completed; open statuses such as `in-progress` are kept as written |
| `priority` | the priorities above your default, highest first, are 1, 2, 3; the default and below are 4 |
| `scheduled` | do-on date and time |
| `due` | deadline (a time of day in it is kept, not synced) |
| `tags` (not the task tag) and `contexts` | labels |
| `projects` | the first link that names a project file of the vault; otherwise the Inbox |
| `timeEstimate` | estimate, in minutes |
| `recurrence`, `recurrence_anchor` | repeat rule; the `DTSTART` part is kept |
| `complete_instances` | listing the current occurrence's date completes it |
| `completedDate` | done date |
| `timeEntries` | your time entries (other members' are read-only) |
| the note's text | description |

`dateModified` is set whenever the vault changes a value. `dateCreated`, `blockedBy`, reminders, pomodoros, calendar links and any other key are kept but not synced. A rule OpenTodo can't express (hourly, several weekdays per month…) or a value in a form the vault can't read makes that one field read-only for the note, with a warning.

Merging works as for lines. When the same field changed on both sides the app wins, and the note's value goes to `tasknotes.conflict.md` in the vault folder.

| Since the last sync | Result |
| --- | --- |
| Note deleted, task unchanged | task trashed |
| Note deleted, task changed | note written back |
| Task trashed in the app, note unchanged | note removed (the task, with its text, is in the trash) |
| Task trashed in the app, note edited | note kept and no longer synced; reported as a conflict |
| Note archived in TaskNotes | not synced in either direction until the archive tag is removed; then the app's values are written to it |

The vault doesn't write new notes for tasks created elsewhere: those go to project files. `ot vault status` lists changed task notes too, and `ot vault watch` watches the linked folder.

## Limits

1 MB and 5,000 task lines per file, 20,000 tasks, 64 KB per task note or note, 5,000 notes. A task note counts as one task. Over a limit, nothing is written or sent.

A file that iCloud Drive has not downloaded yet (only a `.<name>.icloud` placeholder is there) is skipped, and its tasks are left alone until it arrives.

## Encrypted accounts

Run `ot encryption unlock` first: the server sees only ciphertext, but the files, task notes and notes are plain text. A value that can't be decrypted shows as "Encrypted item" and is never sent back. Run `ot encryption lock` when done.
