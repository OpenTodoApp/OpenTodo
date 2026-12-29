## ADDED Requirements

### Requirement: Projects that need no next action have none
A project whose "Needs a next action" setting is off (project-organization "Needs a next action setting") SHALL never be stalled and never be listed as without a next action: not in the weekly review's project walk and summary, not in the Monthly look, not in the count on Anytime's next actions, and not in the weekly email digest. It SHALL have no next action: Anytime with First task per project SHALL leave it out and its card in the weekly review SHALL have no Next action line. Its tasks SHALL stay actionable under the usual rules and appear everywhere else as before, and its health SHALL be unchanged. These SHALL be derived on the device and on the server from synced rows, with no write, and the web app and the server SHALL agree, checked by cases in the shared next-action vectors. A change of the setting on another device SHALL take effect here once it syncs, with no write on this device.

#### Scenario: A family list
- **WHEN** "Family" has the setting off, only Someday tasks, and its oldest open task is two months old with nothing completed since
- **THEN** it is neither stalled nor without a next action in the review, on Anytime or in the digest

#### Scenario: No next action is picked
- **WHEN** "Family" has the setting off and the actionable task "Book the photographer"
- **THEN** Anytime with First task per project does not list it, its review card shows no Next action line, and Anytime in full still lists "Book the photographer"

#### Scenario: Turned back on elsewhere
- **WHEN** another device turns "Needs a next action" back on for "Family", which syncs
- **THEN** "Family" is listed as without a next action on this device again, with no write here

## REMOVED Requirements

### Requirement: Projects that need no next action are not flagged
**Reason**: Replaced by "Projects that need no next action have none", which also stops listing such a project's next action (#3838).
**Migration**: None; nothing is stored.
