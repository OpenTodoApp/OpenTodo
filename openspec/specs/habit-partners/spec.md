# habit-partners Specification

## Purpose
Two people on one server share a single habit: one does it and the other cheers, or both do it, each with a habit of their own. This spec says who sees what, what they can send each other, and how the app shows it, with nothing ever said about a missed day.

## Requirements

### Requirement: Inviting a partner to a habit
A signed-in person SHALL be able to invite someone by email to one of their open habits, as `watch` (the inviter does the habit, the partner only sees it) or `together` (each does a habit of their own). `POST /api/v1/habits/{id}/partners` SHALL answer 202 `{pending: true}` for every well-formed address, whether or not an account has it, and SHALL count toward the hourly budget of adding people by email. An invitation SHALL expire after 14 days. Partnerships are server state, never ops: inviting, answering and stopping need a connection.

#### Scenario: Invite someone with an account
- **WHEN** Ana invites Ben by his email to "Run" as `watch`
- **THEN** the response is 202, Ben has a notification naming Ana and "Run", and Ben sees none of its days

#### Scenario: Invite an unknown address
- **WHEN** Ana invites an address no account has
- **THEN** the response and Ana's list are the same as for an address with an account

#### Scenario: Unauthenticated
- **WHEN** the invitation is posted without a session or token
- **THEN** the response is 401 and nothing is stored

#### Scenario: Offline
- **WHEN** the device is offline
- **THEN** Invite is disabled and says it needs a connection

### Requirement: What an invitation shows and refuses
Until they accept, the invited person SHALL be shown only the habit's name, its schedule, the mode and the inviter's name. Inviting SHALL be refused for a habit in a shared project (409 `habit_shared`), for an account with end-to-end encryption (409 `encryption_enabled`), for oneself (400) and beyond five partners per habit (409 `limit_reached`).

#### Scenario: Habit in a shared project
- **WHEN** Ana invites Ben to a habit in a shared project
- **THEN** the response is 409 `habit_shared` and nothing is stored

### Requirement: Accepting an invitation
Only the invited person SHALL be able to accept. Accepting `together` SHALL link one of their own open habits (`habit_id`), or, without one, create a habit in their personal space with the same title, rule, goal, unit and colour through the op log, and SHALL never copy notes, the anchor, the project or reminders. An encrypted account SHALL NOT accept `together` (409 `encryption_enabled`). Anyone else SHALL get 404.

#### Scenario: Together from nothing
- **WHEN** Ben, who has no such habit, accepts Ana's `together` invitation to "Run", `every mon, wed, fri`
- **THEN** Ben has a habit "Run" of his own with that rule, on every device after sync, and each sees the other's

#### Scenario: Someone else's invitation
- **WHEN** Cleo accepts or stops a partnership between Ana and Ben
- **THEN** the response is 404 and nothing changes

### Requirement: Declining, withdrawing and stopping
`DELETE /api/v1/habit-partners/{id}` SHALL decline, withdraw or stop, for either person, at once and without telling the other, and SHALL delete every cheer between them; both people keep their own habits and history. A declined invitation SHALL keep showing as open to the inviter until it expires, as one to an address without an account does.

#### Scenario: Declined quietly
- **WHEN** Ben declines Ana's invitation
- **THEN** it is gone from Ben's list, and Ana's list still shows it as open

#### Scenario: Stopping
- **WHEN** Ben stops
- **THEN** Ana's habit is in no list of Ben's, their cheers are gone, and Ana's habit and history are unchanged

### Requirement: What a partner sees
`GET /api/v1/habit-partners` SHALL list the caller's invitations and partnerships and, for each accepted one, the other person's habit when that person does it: title, colour, rule, goal and unit, the last seven days with their states, the streak, the kept days and today's state. It SHALL never carry the habit's notes, check-in notes, anchor, tiny version's text, project, reminders or ids of its records, and a partner SHALL NOT be able to change the habit. The numbers SHALL be those the doer's devices compute, on the doer's day.

#### Scenario: Only what was shared
- **WHEN** Ana's "Run" has a note, an anchor and check-in notes, and Ben lists his partners
- **THEN** the answer has its title and days, and none of those texts

#### Scenario: Watching is read-only
- **WHEN** Ben posts to the log route of Ana's habit
- **THEN** the response is 404 and Ana's habit is unchanged

#### Scenario: Another day
- **WHEN** it is already Tuesday for Ben and still Monday for Ana
- **THEN** Ben sees Ana's Monday as today

### Requirement: When the view goes away
The view SHALL be absent when the habit was deleted, is no longer a habit, moved into a shared project or belongs to an account that turned encryption on. A device SHALL keep the last answer and show it offline.

#### Scenario: Encryption turned on later
- **WHEN** Ana turns on end-to-end encryption
- **THEN** Ben's list has the partnership without a habit

### Requirement: Cheers, waves and thank you
A person SHALL be able to send their partner a cheer, one line of 1 to 140 characters that may be only emoji, about a habit that partner does; to send a wave, at most one per habit and doer's day, only while that habit's day is still to do; and to thank for a cheer they received. In `watch` only the partner can send, since only the inviter does a habit.

#### Scenario: A cheer
- **WHEN** Ben sends "Go Ana! 🎉" on "Run"
- **THEN** Ana has a notification with Ben's name and the text, and can thank him once

#### Scenario: A wave when it is done
- **WHEN** Ana has kept "Run" today and Ben sends a wave
- **THEN** the response is 409 `nothing_to_do` and Ana is not notified

#### Scenario: A second wave
- **WHEN** Ben sends a second wave on the same day of Ana's
- **THEN** the response is 409 `already_waved`

#### Scenario: Not accepted yet
- **WHEN** Ana's invitation is open and Ben sends a cheer
- **THEN** the response is 404

### Requirement: How cheers behave
The text SHALL be shown as plain text. A cheer SHALL reach the doer as a notification and on the habit. The app SHALL never send or show a message about a missed day. Beyond 30 messages in 24 hours the response SHALL be 429 `rate_limited`. Sending needs a connection.

#### Scenario: Too many
- **WHEN** Ben sends a 31st message within 24 hours
- **THEN** the response is 429 `rate_limited` and Ana is not notified

### Requirement: Sealed notes
A partner SHALL be able to leave a sealed note that opens after 1 to 100 more kept days of the doer. Until it opens, the doer SHALL be told who left it and how many kept days are left, and the server SHALL NOT send its text to the doer. It SHALL open once the doer's kept days reach the number, and SHALL stay open. The sender SHALL see their own text. At most five may wait per sender and partnership.

#### Scenario: Opens by itself
- **WHEN** Ben leaves "Dinner is on me" for 3 kept days and Ana keeps "Run" three more times
- **THEN** Ana's list says two days left, then one, without the text, and then shows "Dinner is on me"

#### Scenario: A day taken back
- **WHEN** a sealed note has opened and Ana clears a day
- **THEN** the note stays open

### Requirement: Days together
For an accepted `together` partnership the list SHALL carry the number of dates since it was accepted on which both kept their habit, done or tiny. It SHALL only be a count: a missed day SHALL NOT reset it.

#### Scenario: One misses a day
- **WHEN** both kept Monday and Wednesday and only Ana kept Tuesday
- **THEN** the count is 2

### Requirement: Closed on the demo
With demo mode on, every habit partner route SHALL answer 403 `demo_restricted`, so sandboxes cannot reach each other, and the app SHALL not offer partners there.

#### Scenario: Demo visitor
- **WHEN** a demo sandbox invites a partner
- **THEN** the response is 403 `demo_restricted`

### Requirement: Partners on the Habits screen
A habit done together SHALL be one card on the Habits screen instead of a row: two rings, mine and my partner's, apart while either is to do and joined once both are done, the days together, and the last seven days of both, where a day both kept is one shape. My ring SHALL check in and undo as a row's does. A habit I cheer for SHALL be a row under **Cheering for** with the partner's days, and Wave while its day is to do. A `together` habit whose partner's habit cannot be shown SHALL stay an ordinary row. A missed day SHALL be an empty mark, never red and never named as missed to the partner in a message.

#### Scenario: The rings join
- **WHEN** Ben has kept "Run" today and Ana checks in on her ring
- **THEN** the rings join with a check at once, also offline, and today is one shape in the week

#### Scenario: A phone
- **WHEN** Ana opens Habits on the phone screens
- **THEN** the cards, invitations and habits to cheer for are there too

### Requirement: A partner's page
`/habits/with/<id>` SHALL show one partnership: accepting or declining an invitation, the rings and week, the messages and sealed notes, sending a cheer, a wave or a sealed note where the partner does a habit, and stopping, which asks first and says what is deleted. Changes SHALL be disabled offline. An id that is not the reader's SHALL say so, with a way back. A notification about a partner SHALL open this page.

#### Scenario: A closed note
- **WHEN** Ana opens the page while Ben's note needs two more kept days
- **THEN** it says who left it and "Opens after 2 more days", without the text

#### Scenario: From the bell
- **WHEN** Ana chooses "Ben cheered for Run" in the bell
- **THEN** the page of that partnership opens

#### Scenario: Over
- **WHEN** Ana opens the page after Ben stopped
- **THEN** it says they are not partners any more
