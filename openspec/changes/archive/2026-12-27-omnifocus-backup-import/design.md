## Context

OmniFocus stores its database as a package (a folder): a master `00000000000000=<id>+<id>.zip` and dated transactions `<yyyyMMddHHmmss>=<id>+<id>.zip`, each holding one `contents.xml` in the namespace `http://www.omnigroup.com/namespace/OmniFocus/v2`. A backup (`.ofocus-backup`) is the same package under another extension. Sources: Omni's manual (backups and Revert to This Backup), the community format notes at github.com/tomzx/ofocus-format (branch 2.0), and Omni's forum on the `op` attribute and encryption. Omni publishes no schema, and we have no real backup from a user: the fixtures are built by hand from those notes.

## Decisions

D1. Container. A browser uploads a file, not a folder, so the package arrives as a ZIP (Finder → Compress). `parseArchive` and `DetectedFormat` recognise it before the generic one-level `expandInner`, by entries whose base name matches the transaction pattern and ends in `.zip`. Each inner ZIP is unpacked with `readArchiveWithin` inside what the outer archive left of the same budget (10× the upload limit), so the total unpacked size never exceeds the existing limit. An inner archive must hold `contents.xml`; other entries (`.client`, `.capability`, plists) are ignored. A bare `contents.xml` (or a ZIP holding just one) is read as one transaction.

D2. Order of transactions. Inner ZIPs sort by base name (the zero master first, then the timestamps). Each element with an `id` is added (no `op`, or `add`), replaced (`update`: OmniFocus writes the whole record), removed (`delete`) or ignored (`reference`, a copy for context). Elements without an id are ignored.

D3. XML safety. `encoding/xml` never fetches external entities and knows only the five predefined ones; the reader also refuses any `<!DOCTYPE …>` directive, nesting deeper than 64 elements, and more than `MaxRows` records. An entry that is not a ZIP, or an `encrypted` metadata file in the package, is refused with "this database is encrypted; in OmniFocus choose File → Export → Backup Document and upload that".

D4. Mapping.
- `<folder>` → a project row; its parent folder → `ParentSourceID`, so folders become parent projects as Things areas do.
- `<task>` with `<project>` → a project row; `<project><folder idref>` its parent. `status` done or dropped → archived with a warning; inactive → active with a warning. A single-actions list is an ordinary project.
- other `<task>` → a task row: its parent chain gives the project (nearest project) and parent (nearest action). An `<inbox>true` action without a parent goes to the Inbox.
- `<context>` → label names; the action's `<context idref>` first, then its `<task-to-tag>` links by `rank-in-task`, without duplicates.
- `<name>`, `<note>` (rich text: the text of each paragraph, one per line), `<added>` → created, `<start>` → start date, `<due>` → due with its time, `<planned>` → due and `<due>` then the deadline (as the CSV), `<completed>` → completed at, `<hidden>` on an action (dropped) → completed with a warning, `<estimated-minutes>`, `<flagged>` → priority 1.
- `<repetition-rule>` (an RRULE) through `recurrence.FromRRULE` anchored on the due date; `repetition-method` `start-after-completion` or `due-after-completion` adds "after completion". An OmniFocus 1 `<repeat>` (`@1w`) becomes "every week". A rule we cannot express keeps the task without a repeat and warns with the rule.
- Dates with `Z` or an offset are instants, read in the import's time zone; dates without a zone (floating, OmniFocus 3 and later) keep their wall clock.

D5. Order. Rows are emitted depth first, each level by `<rank>` (then by id), so the planner's increasing positions keep the OmniFocus order of folders, projects, actions and subtasks.

D6. Source ids. `omnifocus:<OmniFocus id>`: stable across backups, so importing a newer backup skips what is already there. They differ from the CSV's name digests, so a backup imported after a CSV of the same data duplicates it; the guide says to pick one.

D7. Format choice. `omnifocus-csv` and `omnifocus-backup` are siblings: when one is chosen and the file is the other, the file is read as what it is and the preview shows the detected format. The switch picker and the migration matrix stay on `omnifocus-csv` (the matrix needs a real-account fixture, which only the CSV has).

## Data model

No new field and no op change: rows use existing fields (recurrence, start, deadline, parent project).

## Size and memory

No dependency (standard library `archive/zip` and `encoding/xml`). Memory stays within the existing archive budget; the XML is decoded token by token into small records.

## Risks

- Real backups may use elements or values the notes do not show. Unknown elements are ignored; the switch matrix keeps "last checked" for the CSV only, and the reply to the reporter asks for a small anonymised backup to verify against.
- Encrypted local databases cannot be read; the message says what to do.

## Interface

No new screen. The import screen gets one format label, "OmniFocus (backup)", and accepts `.xml`.
