## ADDED Requirements

### Requirement: Mark all notifications as read
While any notification other than an unanswered membership invitation is unread, the bell's list SHALL offer **Mark all as read**, which SHALL mark every such notification read on the device at once, offline included, and confirm each with the server through the existing read route as opening its task does; a confirmation that fails SHALL stay pending and be retried with the next sync. Membership invitations SHALL stay unread until answered. The bell's marker SHALL disappear when nothing is left unread.

#### Scenario: Many assignments
- **WHEN** a member has 40 unread assignment notices and chooses Mark all as read
- **THEN** all 40 read as read at once, the bell's dot disappears, and the server holds them read after the next sync

#### Scenario: An invitation waits
- **WHEN** the list also holds an unanswered invitation and the user chooses Mark all as read
- **THEN** the invitation stays unread with its Accept and Decline
