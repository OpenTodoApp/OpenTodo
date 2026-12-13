## ADDED Requirements

### Requirement: An amount mark sweeps to its share
Wherever an amount habit's day mark is shown filled by its share of the day's amount, a change of that share SHALL sweep the filled part from the old share to the new one over the moment duration, forward when a step is added and back when one is taken away. Under the system's reduced-motion setting, or with the app's motion set to none, the share SHALL change at once. The sweep SHALL change nothing but how the mark is drawn.

#### Scenario: A step sweeps the fill
- **WHEN** the user adds a glass to "Water, 8 glasses" holding 3
- **THEN** the mark's fill sweeps from three eighths to four eighths

#### Scenario: Reduced motion
- **WHEN** reduced motion is on and the user adds a step
- **THEN** the mark shows the new share at once
