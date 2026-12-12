## ADDED Requirements

### Requirement: Links in titles
A task's or a habit's title MAY hold Markdown links, `[text](address)`, stored exactly as written. Wherever the web app or a shell shows a title (rows, cards, the task and habit pages while not editing, Today's habit cards, the Habits screen, search results, notifications the device shows, the window title), a link SHALL read as its text. On the task page and the habit page the text SHALL be a link that opens its address as the app opens a note's links: `http` and `https` in a new tab without the referrer, `mailto` through the system, and a link into another app only when the viewer's own list allows its scheme ("Links open for the viewer's list only"). Any other address, one on the deny list of `app-links`, and one holding a control, format or separator character SHALL read as its text with no link. A title SHALL be shown as text and links only, never as HTML. The field that edits a title SHALL show the Markdown. When the task has no origin, the row's link item ("A task's link in its row") SHALL be the title's first link that opens for the viewer, before its link attachments. Readers outside the app (CalDAV, the calendar feed, exports, the REST API, the CLI, MCP, the assistant and email) SHALL keep the stored text unchanged. It is display only: it writes nothing, works offline from the device's rows and converges with the title.

#### Scenario: A link in a title
- **WHEN** a task is titled `[Review project documentation](https://example.com/docs)`
- **THEN** its row reads "Review project documentation" and ends with a link item reading "example.com", and its page shows "Review project documentation" as a link to `https://example.com/docs`

#### Scenario: A dangerous address
- **WHEN** a task is titled `[Click](javascript:alert(1))`
- **THEN** every place reads "Click" with no link, and the stored title is unchanged

#### Scenario: An app link
- **WHEN** a habit is titled `[Log mood](shortcuts://run-shortcut?name=Mood)` and Ana allowed `shortcuts` while Ben did not
- **THEN** both read "Log mood"; on Ana's device it opens after the first confirmation, on Ben's it is text

#### Scenario: Other readers
- **WHEN** a CalDAV client reads that task
- **THEN** its `SUMMARY` is `[Review project documentation](https://example.com/docs)`, as stored
