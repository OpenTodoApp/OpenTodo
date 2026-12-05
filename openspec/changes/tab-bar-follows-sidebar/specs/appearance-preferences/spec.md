## MODIFIED Requirements

### Requirement: Sidebar destinations preference
Each user SHALL have a synced list of promoted destinations, shown after the six primary sidebar items. Any of these can be promoted: Completed, Updates, Trash, New view, Focus, Habits while it is on, Projects (All projects) and Notes (the Notes page) while Notes is on. The default is empty. Settings → Appearance SHALL offer one switch per destination, in every "How you work" mode. A client SHALL ignore unknown entries and keep the stored value unchanged. An entry written before this version for a place that is no longer a destination (Loop home, Next, Anytime, Waiting, Someday, Assigned to me) SHALL be ignored the same way and kept; Anytime is a primary destination, and a promoted Waiting, Someday or Assigned to me SHALL be shown in the Favourites group as a pinned built-in view (`custom-views` "Built-in views") until it is unpinned, which removes that entry from the list.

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

#### Scenario: Promote Projects
- **WHEN** the user turns on Projects in Settings → Appearance, offline
- **THEN** Projects is listed last among the primary items at once, opens All projects, the change reaches the user's other devices after sync, and a client that predates this change ignores the `projects` entry and keeps the stored value unchanged

#### Scenario: Promoted Notes in the Notes space
- **WHEN** the user promoted Notes and taps it in the Tasks space
- **THEN** the Notes page opens and the sidebar shows the Notes space, whose rows do not include a Notes destination

### Requirement: Primary destination order
Each user SHALL have a synced order of the primary sidebar destinations. Settings → Appearance SHALL list the destinations that can be primary in that order: Inbox, Today, Upcoming, Anytime, Calendar and Views, and the promotable ones with their "Show in sidebar" switch. Each row SHALL have a drag handle and Move up and Move down in its menu, and Alt+↑ and Alt+↓ SHALL move the focused row.

The sidebar SHALL list the primary destinations that are shown in this order:
- destinations missing from it follow in the default order;
- ids a client does not know, and ids of places that are no longer destinations, are ignored and kept.

The order is an additive field of the user's preferences row, separate from the promotion list: written offline through the outbox, converging by last-writer-wins on the whole order, and included in the export. It SHALL apply in every "How you work" mode. On a phone the tab bar lists the first three primary destinations shown in this order, then Search, which is not a destination and stays last; the bar never holds more than three destinations. The drawer lists the remaining primary destinations in the stored order and does not repeat the three the bar holds. The bar reads the stored order from the local preferences row, so it is right offline and follows a reorder from another device after sync.

#### Scenario: Move Today first
- **WHEN** the user moves Today above Inbox with Move up in Settings → Appearance
- **THEN** the sidebar lists Today, Inbox, Upcoming, Anytime, Calendar, Views on this device at once and on the user's other devices after sync

#### Scenario: Phone tab bar follows the order
- **WHEN** the user moved Today above Inbox and opens the app on a 390 px phone
- **THEN** the tab bar shows Today, Inbox, Upcoming and Search, and the drawer lists Anytime, Calendar and Views without repeating those three

#### Scenario: Keyboard
- **WHEN** focus is on the Calendar row of the list and the user presses Alt+↑ twice
- **THEN** Calendar moves above Anytime and Upcoming, the change is announced, and focus stays on the Calendar row

#### Scenario: Newly promoted destination
- **WHEN** the stored order holds `today,inbox,upcoming,anytime,calendar,views` and the user promotes Completed
- **THEN** Completed is listed last among the primary destinations, and can then be moved

#### Scenario: Order from before
- **WHEN** the stored order is `today,inbox,someday,upcoming,calendar` from an earlier version
- **THEN** the sidebar lists Today, Inbox, Upcoming, Calendar, Anytime, Views, and the stored order is unchanged

#### Scenario: Concurrent reorders
- **WHEN** the laptop moves Calendar first and the phone moves Upcoming first, both offline, then both sync
- **THEN** every device shows the order written last, whole

#### Scenario: Older client
- **WHEN** a client that predates this change syncs a stored order
- **THEN** it shows its default order and keeps the field unchanged, and a later promotion from that client does not remove it

#### Scenario: Phone tab bar takes the first three
- **WHEN** the user moved Calendar above Upcoming and opens the app on a 390 px phone
- **THEN** the tab bar shows Inbox, Today, Calendar and Search, and the drawer lists Upcoming, Anytime and Views
