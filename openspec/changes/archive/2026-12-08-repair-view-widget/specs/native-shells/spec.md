## ADDED Requirements

### Requirement: Isolate workspace widget rows

The widget SHALL select and count rows within the chosen workspace before limiting the list. A missing workspace publication SHALL yield no actionable rows.

#### Scenario: Select a workspace absent from the publication

- **WHEN** the stored workspace has no published slice
- **THEN** the widget shows no rows from another workspace
