## ADDED Requirements

### Requirement: The subject of a written message is read as a quick-add line
When the subject of a message addressed to the user's address carries no reply or forward prefix, the server SHALL read it as a quick-add line with the account's languages, date order, week start, projects and labels (encrypted names are not matched), the day and time of receipt in the time zone of the email digest (else UTC), and the account's Day parts preference, as `POST /api/v1/quick-add/parse` does. The task SHALL take the title, due date and time, deadline, start, evening or part of the day, repeat, project, existing labels, priority, energy and estimate the line gives; a label that does not exist SHALL stay in the title as written. A subject that asks for a reminder, time already spent, a time sector or an assignee SHALL be kept whole as the title, unread, because those need writes the email path does not make. A subject with a reply or forward prefix SHALL keep today's behaviour: the whole subject is the title, in the Inbox, with no date. The task SHALL be written as operations with device id `server` in one batch, so it converges and reaches offline devices on their next sync like any task from email.

#### Scenario: Written to the address
- **WHEN** the user sends a message with subject `Rotate tires Monday p2` to their address
- **THEN** the task "Rotate tires" is due next Monday with priority 2, in the Inbox

#### Scenario: Forwarded message keeps its subject
- **WHEN** the user forwards a message with subject `Fwd: Meeting tomorrow at 3pm`
- **THEN** the task is titled "Meeting tomorrow at 3pm", with no due date

#### Scenario: Project of an encrypted account
- **WHEN** the account is end-to-end encrypted and the subject is `Call plumber #home tomorrow`
- **THEN** the task is due tomorrow and its title keeps `#home`, because the server cannot read project names

#### Scenario: Reminder in the subject
- **WHEN** the subject is `Pay rent tomorrow remind me at 8`
- **THEN** the task is titled "Pay rent tomorrow remind me at 8", with no due date
