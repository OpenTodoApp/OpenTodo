## ADDED Requirements

### Requirement: Honor absolute snooze targets

A custom snooze SHALL preserve its absolute target across an offline delay and schedule replacement, when the web bundle advertises absolute snooze support. Older bundles SHALL offer only the actions they support.

#### Scenario: Deliver a delayed snooze

- **WHEN** a snooze action arrives after its target
- **THEN** the original instant is retained
