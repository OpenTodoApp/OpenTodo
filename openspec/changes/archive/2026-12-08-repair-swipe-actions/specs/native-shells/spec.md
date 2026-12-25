## ADDED Requirements

### Requirement: Cancel interrupted row swipes

When the platform cancels a row swipe at any distance, the app SHALL restore the row without dispatching its action.

#### Scenario: The platform cancels a swipe after the commit threshold

- **WHEN** the pointer is cancelled
- **THEN** the row returns to its original position and the task is unchanged
