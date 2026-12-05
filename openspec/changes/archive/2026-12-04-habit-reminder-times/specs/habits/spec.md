## ADDED Requirements

### Requirement: More reminder times a day
Under **Remind me at**, the habit form SHALL offer **Another time**, up to five more times the same day. Saving SHALL make the earliest time Remind me at's, as "A reminder in the habit form" says, and each other one a reminder at its minutes after the due time, on every scheduled day, in the form's one batch with one Undo, with ids derived from the habit and the time's place so two devices end with the same reminders. The form SHALL show them again in order; a time removed SHALL remove its reminder; clearing Remind me at SHALL remove them all. A reminder's **Done** on a habit SHALL be the habit's check-in: one step of a daily amount, or the day done; on an amount habit the later reminders of the day SHALL still fire while the amount is not reached. It SHALL work offline.

#### Scenario: Push-ups three times a day
- **WHEN** Push-ups has a daily amount of 30 with each check adding 10, Remind me at 10:00 and Another time 15:00 and 20:00, and the person chooses Done on the 10:00 reminder
- **THEN** today's amount is 10 of 30, and the 15:00 and 20:00 reminders still fire today

#### Scenario: Remove a time
- **WHEN** the person removes 15:00 from Push-ups and saves
- **THEN** Push-ups reminds at 10:00 and 20:00 only
