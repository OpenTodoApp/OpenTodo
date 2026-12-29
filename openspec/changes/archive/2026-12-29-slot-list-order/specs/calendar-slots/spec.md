## MODIFIED Requirements

### Requirement: Slots in capacity and lists
A slot SHALL count toward its day's capacity in Day, Week, Month and Plan once, with the greater of its length and the sum of its open shown tasks' estimates, and its tasks SHALL not be counted again; when the estimates exceed the length the slot SHALL read "overfull" in the warning tone ("50m in 45m"). In lists, a task shown in a slot SHALL show the slot's start in the row's time column with the stack icon and the slot's name in its tooltip, adding no row property. When Today or Upcoming is ordered by Due date, ascending or descending, a task shown in a slot without a due time of its own SHALL sort as if it were due at the slot's start; with day parts on, it SHALL keep the part its own fields give it and sort by the slot's start within that part. Manual order SHALL keep the tasks it has placed and order the others the same way. The order SHALL write nothing to the task, so it works offline and every device that holds the same slots and tasks lists them the same. Re-planning the day SHALL treat a slot's interval as occupied and SHALL not move it.

#### Scenario: Slot counted once
- **WHEN** a 45-minute slot holds tasks estimated at 25 minutes in total and the day has a 1-hour task block
- **THEN** the day's capacity counts 1 h 45 m

#### Scenario: Overfull
- **WHEN** a 45-minute slot holds tasks estimated at 50 minutes in total
- **THEN** the slot shows "50m in 45m" in the warning tone and the day counts 50 minutes for it

#### Scenario: Today in calendar order
- **WHEN** a task is in today's 16:00 slot
- **THEN** its row in Today shows 16:00 with the stack icon in the time column, and its tooltip names the slot

#### Scenario: Upcoming orders slots by their start
- **WHEN** tomorrow has a 13:30 slot holding two tasks created first, an 08:00 slot holding two tasks created later and a task due at 10:45, and Upcoming is ordered by Due date ascending
- **THEN** tomorrow lists the 08:00 slot's tasks, then the 10:45 task, then the 13:30 slot's tasks, and descending reverses the three times

#### Scenario: The task is unchanged
- **WHEN** a slotted task is listed at its slot's start
- **THEN** the task still has no due time, and taking it out of the slot puts it back among the day's untimed tasks
