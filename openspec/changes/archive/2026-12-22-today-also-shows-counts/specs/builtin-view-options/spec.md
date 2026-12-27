## MODIFIED Requirements

### Requirement: Today also shows a saved view

Today’s Display options SHALL offer **Also show**, with **Nothing** and every saved list view, stored for the account in `user_prefs.today_view`. With a view chosen, Today SHALL list the view’s open tasks in the view’s own order, in a group named after the view right under Today’s focus; a focus task SHALL stay in the focus, and a task the view lists SHALL leave Today’s other groups. A deleted view or a dashboard SHALL read as none. Upcoming’s Today portion SHALL leave the group out. The Today widget SHALL list the view’s tasks first and count them, the briefing SHALL count them as Today’s open tasks, and Close the day SHALL count them as planned, a task Today does not list by date staying as it is on What moves unless a decision is chosen for it.

#### Scenario: Picks without a date

- **WHEN** someone chooses the view “Picked today” (`@today`) under Also show and has an undated task labelled today
- **THEN** Today shows a “Picked today” group under the focus with that task, and the dated groups below

#### Scenario: Nothing

- **WHEN** Also show is Nothing
- **THEN** Today lists only the focus and its dated groups, as before

#### Scenario: The day counts the view

- **WHEN** Also show lists an undated task and Today lists one task due today
- **THEN** the Today widget and the briefing count two open tasks, and Close the day keeps the undated one unless moved
