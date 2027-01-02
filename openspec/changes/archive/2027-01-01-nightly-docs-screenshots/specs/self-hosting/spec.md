## ADDED Requirements

### Requirement: The guide's screenshots are taken every night
A workflow SHALL take the screenshots of the user guide from the default branch every night, and from any branch when started by hand, and SHALL upload the pictures that changed with the commit they were taken from. It SHALL hold no write permission. A night on which a screenshot cannot be taken SHALL be reported as any failed nightly check.

#### Scenario: A release after a quiet evening
- **WHEN** a release is prepared and the app has not changed since the night
- **THEN** its screenshots are the ones of the nightly run's artifact, and none is taken again

#### Scenario: A scene stops working
- **WHEN** a change to the app breaks the scene of a screenshot
- **THEN** the next nightly run fails and the `ci-nightly` issue names it
