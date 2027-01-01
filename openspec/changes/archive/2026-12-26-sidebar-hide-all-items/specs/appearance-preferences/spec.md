## MODIFIED Requirements

### Requirement: Sidebar destinations preference
Each user SHALL have a synced list of promoted and hidden sidebar destinations stored in `sidebar_destinations`. Any of the six default-primary destinations (Inbox, Today, Upcoming, Anytime, Calendar and Views) starts shown in the primary sidebar items and MAY be hidden; any of the six More destinations (Completed, Updates, Trash, New view, Focus and Review) starts in More and MAY be promoted to the primary items. A hidden default-primary destination SHALL leave the primary items and appear in More instead, so it stays reachable. A promoted Review SHALL keep its due marker and tooltip (`weekly-review` "Rhythm markers") among the primary items, and SHALL be left out of the primary items and of the Appearance list while the workspace has the Reviews feature off, as Focus is with Focus off and Calendar is with Calendar off; the stored entry SHALL be kept. The default is empty (the six default-primary destinations shown, none promoted, none hidden). Settings → Appearance SHALL offer one switch per destination in the Sidebar destinations list, in every "How you work" mode. Changes SHALL be written offline through the op log and converge by last-writer-wins on `sidebar_destinations`. A client SHALL ignore unknown entries and keep the stored value unchanged. An entry written before this version for a place that is no longer a destination (Loop home, Next, Anytime, Waiting, Someday, Assigned to me, Habits) SHALL be ignored the same way and kept; Anytime is a default-primary destination, Habits is a sidebar space (`app-shell` "Sidebar spaces"), and a promoted Waiting, Someday or Assigned to me SHALL be shown in the Favourites group as a pinned built-in view (`custom-views` "Built-in views") until it is unpinned, which removes that entry from the list.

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

#### Scenario: Hide Anytime and Views
- **WHEN** the user turns off Anytime and Views in Settings → Appearance → Sidebar destinations
- **THEN** Anytime and Views leave the primary sidebar items and appear in More on this device at once and on the user's other devices after sync, and turning either back on returns it to the primary items

#### Scenario: Hide offline and converge
- **WHEN** device A hides Anytime while offline and device B later syncs
- **THEN** device A hides Anytime immediately through the outbox and device B hides Anytime after sync without a reload; concurrent edits to `sidebar_destinations` converge by last-writer-wins

#### Scenario: Older client receives a hidden destination
- **WHEN** a client that predates this change receives `-anytime` in `sidebar_destinations`
- **THEN** it ignores `-anytime`, keeps showing Anytime as before, and keeps `-anytime` in the stored value unchanged

### Requirement: Primary destination order
Each user SHALL have a synced order of the primary sidebar destinations. Settings → Appearance SHALL list every destination that can be primary in that order: Inbox, Today, Upcoming, Anytime, Calendar, Views, Completed, Updates, Trash, New view, Focus and Review, each with its switch to show or hide it among the primary items. Each row SHALL have a drag handle and Move up and Move down in its menu, and Alt+↑ and Alt+↓ SHALL move the focused row.

The sidebar SHALL list the primary destinations that are shown in this order:
- destinations missing from it follow in the default order;
- ids a client does not know, and ids of places that are no longer destinations, are ignored and kept.

The order is an additive field of the user's preferences row, separate from the promotion and hide list: written offline through the outbox, converging by last-writer-wins on the whole order, and included in the export. It SHALL apply in every "How you work" mode. Unless the person chose the tab bar's places ("Tab bar places"), on a phone the tab bar lists Inbox, Today and Upcoming in this order, then Projects. The drawer lists the primary destinations in the stored order and does not repeat those the bar holds. The bar reads the stored order from the local preferences row, so it is right offline and follows a reorder from another device after sync.

#### Scenario: Move Today first
- **WHEN** the user moves Today above Inbox with Move up in Settings → Appearance
- **THEN** the sidebar lists Today, Inbox, Upcoming, Anytime, Calendar, Views on this device at once and on the user's other devices after sync

#### Scenario: Phone tab bar follows the order
- **WHEN** the user moved Today above Inbox and opens the app on a 390 px phone
- **THEN** the tab bar shows Today, Inbox, Upcoming and Projects, and the drawer lists Anytime, Calendar and Views without repeating those three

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

#### Scenario: All twelve destinations have switches in Settings
- **WHEN** the user opens Settings → Appearance → Layout
- **THEN** every row in Sidebar destinations has a switch, with Inbox, Today, Upcoming, Anytime, Calendar and Views on by default and the six More destinations off by default
