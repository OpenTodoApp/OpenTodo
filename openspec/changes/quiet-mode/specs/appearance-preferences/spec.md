## ADDED Requirements

### Requirement: Quiet mode
Each user SHALL have a quiet mode preference, off by default, stored and synced like density as an additive personal preference, and applied at once on every device. While it is on, the app SHALL show no counts in the sidebar or tab bar, no app icon badge, no progress percentage, ring or "n of m" on lists, projects and Today, no glance cards, briefing or "Done today" group on Today, and one line per task row holding the title and, when the task has one, its date or time. Priority SHALL show only as the circle's mark, never as a filled colour, and no control SHALL appear or hide while a list scrolls. Every hidden property SHALL stay reachable on the task page, the project menu or Statistics, and an overdue task SHALL keep its date in words. Reminders and assignment notifications SHALL be unchanged. Offline, the preference SHALL apply from the device's copy; concurrent changes on two devices SHALL converge to the last write.

#### Scenario: Turning it on
- **WHEN** the user turns on quiet mode in Settings → Appearance on a laptop with Today showing glance cards and a sidebar count of 12 on the Inbox
- **THEN** Today shows its title and its tasks only, the Inbox shows no count, and the user's phone shows the same after its next sync

#### Scenario: A task with many properties
- **WHEN** quiet mode is on and Today lists "Pay rent" due today at 09:00 with priority 1, the label Bills, two subtasks and a weekly repeat
- **THEN** its row shows "Pay rent" and "09:00" only, and opening it shows every property

#### Scenario: Overdue stays visible
- **WHEN** quiet mode is on and a task was due yesterday
- **THEN** its row still reads "Yesterday"

#### Scenario: Offline and converging
- **WHEN** the phone is offline, the user turns quiet mode on there, and turns it off on the laptop a minute later
- **THEN** once the phone syncs, both devices show quiet mode off
