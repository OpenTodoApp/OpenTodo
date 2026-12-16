## MODIFIED Requirements

### Requirement: Sidebar destinations preference
Each user SHALL have a synced list of promoted destinations, shown after the six primary sidebar items. Any of these can be promoted: Completed, Updates, Trash, New view, Focus and Review. A promoted Review SHALL keep its due marker and tooltip (`weekly-review` "Rhythm markers") among the primary items, and SHALL be left out of the primary items and of the Appearance list while the workspace has the Reviews feature off, as Focus is with Focus off; the stored entry SHALL be kept. The default is empty. Settings → Appearance SHALL offer one switch per destination, in every "How you work" mode. A client SHALL ignore unknown entries and keep the stored value unchanged. An entry written before this version for a place that is no longer a destination (Loop home, Next, Anytime, Waiting, Someday, Assigned to me, Habits) SHALL be ignored the same way and kept; Anytime is a primary destination, Habits is a sidebar space (`app-shell` "Sidebar spaces"), and a promoted Waiting, Someday or Assigned to me SHALL be shown in the Favourites group as a pinned built-in view (`custom-views` "Built-in views") until it is unpinned, which removes that entry from the list.

#### Scenario: Promote Someday
- **WHEN** the user opens Settings → Appearance after this change
- **THEN** Someday has no switch, since it is a built-in view pinned from the Views page, and turning on Completed lists Completed after Views in the primary items on every device after sync

#### Scenario: Older client
- **WHEN** a client that predates this change receives a promotion list containing `trash`
- **THEN** it shows Trash as before and keeps the stored value unchanged

#### Scenario: Open Loops first
- **WHEN** a user in `first` mode opens Settings → Appearance
- **THEN** the destination switches work as in every other mode, and no sentence says that the method arranges the sidebar

#### Scenario: Companion promotes Next
- **WHEN** a user's stored list holds `next` from an earlier version
- **THEN** no Next destination is shown, Anytime is among the six primary destinations, and the stored value is kept unchanged

#### Scenario: A promoted Someday from before
- **WHEN** a user's stored list is `next,someday` from an earlier version
- **THEN** the sidebar shows the six primary destinations, Someday is in the Favourites group, nothing is written, and unpinning Someday writes the list `next`

#### Scenario: Promote Focus
- **WHEN** the user turns on Focus in Settings → Appearance
- **THEN** Focus is listed among the primary items on every device after sync, and a client that predates this change ignores the `focus` entry and keeps the stored value unchanged

#### Scenario: A promoted Habits from before
- **WHEN** a user's stored list is `focus,habits` from an earlier version
- **THEN** Focus is among the primary items, Habits is not, Appearance has no Habits switch, the Habits space is in the switch, and nothing is written; a client that predates this change still shows Habits promoted

#### Scenario: Promote Review
- **WHEN** the user turns on Review in Settings → Appearance while a weekly review is due
- **THEN** Review is listed among the primary items with its due dot on every device after sync, More no longer lists it, and a client that predates this change ignores the `review` entry and keeps the stored value unchanged

#### Scenario: Reviews off
- **WHEN** Review is promoted and the workspace turns the Reviews feature off
- **THEN** Review is neither among the primary items nor in the Appearance list, and the stored promotion is kept for when Reviews is on again
