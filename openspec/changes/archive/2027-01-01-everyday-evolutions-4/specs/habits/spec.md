## ADDED Requirements

### Requirement: Not today for a habit with a target
A due habit with a target per week or month SHALL offer "Not today" in its menus. It SHALL move the habit to the next day its rule allows after today, without writing a check-in, a skip or a slip, and SHALL offer undo. A habit without a target SHALL NOT offer it.

#### Scenario: Put off to tomorrow
- **WHEN** the person chooses "Not today" on a habit due today with a target of 3 a week
- **THEN** the habit is due tomorrow, today has no record, and the week's count is unchanged
