## ADDED Requirements

### Requirement: Passage comments on a note page
Publishing a note page SHALL offer to show the note's passage comments, off by default and not offered for an end-to-end encrypted note. When chosen, the live page SHALL show each open thread: the commented passage, then each comment in order with the member's display name and time. Resolved threads and deleted comments SHALL NOT show, readers SHALL NOT be able to reply, and a page published without the choice SHALL show no comments. The note page status SHALL say whether the page shows comments.

#### Scenario: Comments chosen
- **WHEN** the publisher turns on Show comments and publishes a note with an open thread and a resolved one
- **THEN** a guest sees the open thread's passage and its comments with names, and nothing of the resolved one

#### Scenario: Not chosen
- **WHEN** a note with open threads is published without Show comments
- **THEN** the page shows the note without any comment
