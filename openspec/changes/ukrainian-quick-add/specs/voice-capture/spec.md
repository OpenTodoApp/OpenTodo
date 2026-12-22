## ADDED Requirements

### Requirement: Ukrainian spoken token normalization
Voice capture SHALL offer Ukrainian through the existing recognition language setting and normalize supported Ukrainian spoken cues locally before quick add parses the transcript. It SHALL use uk-UA as the fallback recognition tag when the browser does not supply a Ukrainian region. Existing user consent and configured engine behavior are unchanged.

#### Scenario: Dictated time
- **WHEN** the Ukrainian transcript is Зателефонувати завтра о дев’ятій тридцять
- **THEN** the local normalizer produces Зателефонувати завтра о 9:30 and quick add resolves tomorrow at 09:30

#### Scenario: Dictated priority
- **WHEN** the Ukrainian transcript is Зателефонувати пріоритет три
- **THEN** the local normalizer produces Зателефонувати p3
