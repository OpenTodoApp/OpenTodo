## ADDED Requirements

### Requirement: Link to a comment
A task's address followed by `#comment-<comment id>` SHALL open the task with that comment scrolled into view, focused and highlighted, as choosing the comment in its activity does, once the comment is drawn. Any other fragment SHALL open the task as before. It SHALL work in the browser, the installed web app and the native apps, offline from the device's copy, and SHALL need no server change.

#### Scenario: A link to the second comment
- **WHEN** someone opens `/task/t1#comment-c2` for a task with the comments c1 and c2
- **THEN** the task opens with c2 in view and focused

#### Scenario: Another fragment
- **WHEN** someone opens `/task/t1#comments`
- **THEN** the task opens at its top, as without a fragment
