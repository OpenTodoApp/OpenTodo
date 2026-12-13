## ADDED Requirements

### Requirement: Target habits in the Today widget
The Today widget SHALL omit the earlier date and overdue status for a weekly or monthly target habit, including the overdue count while locked. It SHALL preserve ordinary overdue tasks and scheduled habits. The rule SHALL work offline from local records and converge on the same display after sync for the same logical day.

#### Scenario: Weekly run
- **WHEN** a weekly target of one run started on December 6 and appears in Today on December 13
- **THEN** the widget shows it in Today without December 6 and excludes it from the overdue count
