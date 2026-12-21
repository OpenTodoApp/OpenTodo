# notes-import Specification

## Purpose
Notes kept in other apps, a Markdown folder or an Evernote export, brought in as OpenTodo notes.

## Requirements

### Requirement: Markdown notes
The importer SHALL read format `markdown-notes` from a ZIP whose files include Markdown files (`.md`, `.markdown`) and no file of another format, or from one uploaded file whose name ends in `.md` or `.markdown`; it SHALL NOT detect it from content alone. Each Markdown file SHALL become a standalone note titled by its front matter's `title`, else its first line when that is a level-one heading (removed from the text), else its file name without the extension (a TextBundle's folder name); its text SHALL be the rest of the file. Front matter `tags` and inline `#tags` outside code, not made of digits only, SHALL become labels, at most 10 a note with a warning for the rest; `created` or `date` SHALL become its creation time. Files in hidden folders SHALL be skipped and other files counted in a preview note, not imported.

#### Scenario: An Obsidian vault
- **WHEN** the user imports a ZIP of a vault holding `Kitchen.md` with front matter title "Kitchen plan" and tags `home`, and `photo.png`
- **THEN** the preview shows one note to create, one new label and "1 other file (images, attachments) not imported", and the import creates the note "Kitchen plan" with the label home

### Requirement: Evernote exports
The importer SHALL detect format `enex` by `<en-export` near the start of the file. Each note SHALL become a standalone note with its title, its creation time, its tags as labels and its content written as Markdown (headings, paragraphs, emphasis, links, lists, checklists, quotes, code blocks, rules, simple tables); a clipped page's source URL SHALL be a link at the end. Attached files SHALL be counted in a preview note, not imported; encrypted text SHALL be left out with a warning on the row.

#### Scenario: A checklist
- **WHEN** an Evernote note holds a ticked to-do "Passport" and an open one "Charger"
- **THEN** the imported note's text has the checklist lines "- [x] Passport" and "- [ ] Charger"

### Requirement: Links and repeat imports
A wiki link `[[Title]]`, `[[Title#Heading]]` or `[[Title|text]]` naming another note of the same upload (title, case ignored) SHALL become a link to that imported note; one naming no note of the upload SHALL keep its text, and an embed `![[…]]` SHALL stay as written. Imported notes SHALL go to the target project when one is chosen, else be personal. Importing the same file again SHALL skip the notes it created, and undo SHALL remove them.

#### Scenario: Linked notes
- **WHEN** `Kitchen.md` says `[[Suppliers|the list]]` and the upload holds `Suppliers.md`
- **THEN** the note "Kitchen plan" links "the list" to the imported note "Suppliers", and Suppliers lists Kitchen plan under Linked references
