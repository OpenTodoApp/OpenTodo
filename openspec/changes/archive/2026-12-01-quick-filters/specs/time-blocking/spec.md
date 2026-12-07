## MODIFIED Requirements

### Requirement: Duration filter
Inbox, Today, Upcoming and project views SHALL offer a duration filter with "Quick wins" (15 minutes or less), "Under 30 min", "Over 1 h" and "Unestimated" as quick filters of the Filter action in the page header (OpenSpec `filter-queries`, "Quick filters menu"), each one line without a description. The options SHALL not be shown while no filter is active; an active filter SHALL be one chip in the header with a clear control. The filter SHALL apply to the local data, persist per device across reloads, and use one duration predicate that later filter features can reuse.

#### Scenario: Quick wins
- **WHEN** the user opens Filter in Today's page header and turns on "Quick wins"
- **THEN** only open tasks with an estimate of 15 minutes or less remain, and a "Quick wins" chip with a clear control is shown in the header

#### Scenario: No filter, no chips
- **WHEN** no duration filter is active in the Inbox
- **THEN** no filter options are rendered above the list

#### Scenario: Filter persists offline
- **WHEN** the device is offline, a filter is active and the page is reloaded
- **THEN** the same filter is still active
