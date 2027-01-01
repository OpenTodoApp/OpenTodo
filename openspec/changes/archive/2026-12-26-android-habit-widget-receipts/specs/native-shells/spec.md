## ADDED Requirements

### Requirement: Confirm the dated habit action

A habit widget worker SHALL accept only a receipt matching the queued habit, logical day, action and optional amount. The web engine SHALL confirm an already satisfied request or a successful local write for that day. A refresh while the worker is saving SHALL preserve the action. Offline, the app SHALL keep the operation locally and retry sync on reconnect without replaying a confirmed action. The widget and other devices SHALL converge through the ordinary op log.

#### Scenario: An earlier publication finishes last
- **WHEN** a newer handover has confirmed the check and an older unlocked snapshot arrives
- **THEN** the widget keeps the newer check

#### Scenario: The action completes before the observer loads
- **WHEN** a dated check has been saved before the worker starts waiting for its result
- **THEN** the app acknowledges that check without waiting for the timeout

#### Scenario: A different or unavailable habit
- **WHEN** the worker receives a receipt for a different check or its engine cannot save the requested day
- **THEN** the worker leaves the request unconfirmed

#### Scenario: A stale weekly series
- **WHEN** a person checks a habit whose previous due day is earlier than the day shown on the widget
- **THEN** the check applies to the day shown even when the previous due day is still open

#### Scenario: An answered reminder
- **WHEN** a shell supports dated withdrawals and a widget checks in the habit
- **THEN** the app hands over the answered reminders before the background page closes
