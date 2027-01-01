## ADDED Requirements

### Requirement: In touch after a task done with someone
When the user completes a task linked to exactly one person who is neither archived nor dead and whose history has no day for today, and People is on, the completion's notice SHALL offer **In touch today** beside Undo. Choosing it SHALL add today to their history as one step of Undo; not choosing it SHALL write nothing.

#### Scenario: Wished Lena a happy new year
- **WHEN** the user ticks the subtask "Lena" of "Happy new year" and chooses In touch today
- **THEN** Lena's page says the user was in touch today

#### Scenario: Already in touch
- **WHEN** the user was in touch with Lena earlier today and ticks her subtask
- **THEN** the notice offers only Undo

### Requirement: Reach the person of a task
When an open task is with one person, its With line SHALL end in a button that calls their first phone number and one that writes to their first email address, each only when they have one.

#### Scenario: Call from the subtask
- **WHEN** Lena has a phone number and the user opens her subtask
- **THEN** one tap on the phone button starts a call to her number
