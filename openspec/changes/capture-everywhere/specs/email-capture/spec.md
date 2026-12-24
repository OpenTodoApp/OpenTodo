## ADDED Requirements

### Requirement: The subject of a written message is read as a quick-add line
When the subject of a message addressed to the user's address carries no reply or forward prefix, the server SHALL read it as a quick-add line with the account's languages, date order, week start, projects and labels (encrypted names are not matched), the day and time of receipt in the time zone of the email digest (else UTC), and the account's Day parts preference, as `POST /api/v1/quick-add/parse` does. The task SHALL take the title, due date and time, deadline, start date, repeat, project, labels, priority and estimate the line gives; words quick add does not take from a subject (reminders, assignees, links) SHALL stay in the title. A subject with a reply or forward prefix SHALL keep today's behaviour: the whole subject is the title, in the Inbox, with no date. The task SHALL be written as operations with device id `server` in one batch, so it converges and reaches offline devices on their next sync like any task from email.

#### Scenario: Written to the address
- **WHEN** the user sends a message with subject `Rotate tires Monday p2` to their address
- **THEN** the task "Rotate tires" is due next Monday with priority 2, in the Inbox

#### Scenario: Forwarded message keeps its subject
- **WHEN** the user forwards a message with subject `Fwd: Meeting tomorrow at 3pm`
- **THEN** the task is titled "Meeting tomorrow at 3pm", with no due date

#### Scenario: Project of an encrypted account
- **WHEN** the account is end-to-end encrypted and the subject is `Call plumber #home tomorrow`
- **THEN** the task is due tomorrow and its title keeps `#home`, because the server cannot read project names
