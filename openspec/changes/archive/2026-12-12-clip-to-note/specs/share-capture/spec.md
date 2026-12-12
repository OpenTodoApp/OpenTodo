## MODIFIED Requirements

### Requirement: Capture as a note
The capture screen SHALL offer Task or Note, Task by default, remembering the last choice on the device; a share with `kind=note` SHALL open on Note. As a Note it SHALL show a title field prefilled with the shared title, the text prefilled as a clip (the shared text as a Markdown quote, then a link to the shared URL named after the shared title or the URL's host), and the project picker; text the user has not edited SHALL follow the Task/Note choice. Saving SHALL create a standalone note with that title, the text and the picked project, as one undoable step, without fetching the shared page. A share that carries files SHALL offer Task only.

#### Scenario: Save a link as a note
- **WHEN** the capture screen opens with title `Oak shelves`, text `the one with brackets` and url `https://example.org/shelves`, the user picks Note and saves
- **THEN** a note titled "Oak shelves" exists whose text is the quote "the one with brackets" followed by the link "Oak shelves" to the URL, and no task was created

#### Scenario: Files stay a task
- **WHEN** a photo is shared
- **THEN** the capture screen offers no Note choice

## ADDED Requirements

### Requirement: Clips from one page gather in one note
When a share captured as a note has a URL and a live, non-template note's text links to that URL, the capture screen SHALL offer "Add to <that note's title>", ticked, in place of the title field. Saving SHALL add the text, without its source link, at the end of that note as a pending append and open the note; unticking SHALL make a new note.

#### Scenario: A second highlight
- **WHEN** the user clips "second part" from `https://example.org/shelves` after an earlier clip from it made the note "Oak shelves"
- **THEN** the note "Oak shelves" ends with the quote "second part" and no other note was created

### Requirement: Clip to note from the extension
The browser extension SHALL offer "Clip to note in OpenTodo" in the context menu of pages and selections. It SHALL open the capture screen with the page's title, URL and selection and `kind=note`, also after the first-run options page.

#### Scenario: Clip a selection
- **WHEN** the user selects a paragraph and chooses Clip to note in OpenTodo
- **THEN** the capture screen opens on Note with the paragraph as a quote and a link to the page
