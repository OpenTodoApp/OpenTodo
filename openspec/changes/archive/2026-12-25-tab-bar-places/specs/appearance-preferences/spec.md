## ADDED Requirements

### Requirement: Tab bar places
Each user SHALL be able to choose the four places of the phone's tab bar, in order, in Settings → Appearance → Layout under **Tab bar**, shown on a phone, on a touch tablet and in the native frame. Each of the four rows SHALL offer Inbox, Today, Upcoming, Anytime, Calendar, Projects, Notes and Habits (each of the last three only while its feature is on in the current workspace), the person's saved views and their open projects; choosing a place another row holds SHALL swap the two. Each row SHALL have Move up and Move down, and **Reset** SHALL return to the default once the bar differs from it. The tab bar, the touch tablet's rail and the native frames SHALL show the chosen places in that order.

The choice is an additive field of the user's preferences row: written offline through the outbox, converging by last-writer-wins on the whole list, and included in the export. Without a stored choice the bar SHALL be the default of "Phone navigation". On read, a stored place that is unknown, repeated, a saved view or project that no longer exists or is archived, or a feature that is off SHALL be shown as the first default place the bar does not hold, and the stored value SHALL stay unchanged. The bar reads the choice from the local preferences row, so it is right offline and follows a change from another device after sync.

#### Scenario: Calendar instead of Upcoming
- **WHEN** the person chooses Calendar in the third row of Tab bar on a phone
- **THEN** the tab bar shows Inbox, Today, Calendar and Projects at once on this phone, and on their other phones after sync

#### Scenario: Swap two places
- **WHEN** the bar is Inbox, Today, Upcoming, Projects and the person chooses Projects in the first row
- **THEN** the bar is Projects, Today, Upcoming, Inbox

#### Scenario: Move a place
- **WHEN** the person uses Move up on the Today row
- **THEN** Today and Inbox change places in the list and in the bar

#### Scenario: A deleted view
- **WHEN** the saved view in the bar's fourth place is deleted on another device and the change syncs
- **THEN** the fourth tab becomes Projects, and when the view is restored from the Trash it comes back

#### Scenario: Calendar turned off
- **WHEN** Calendar is in the bar and the workspace turns the calendar feature off
- **THEN** the bar shows the first default place it does not hold instead, and the stored choice is unchanged

#### Scenario: Reset
- **WHEN** the person taps Reset under Tab bar
- **THEN** the stored choice is cleared and the bar follows the destination order again

#### Scenario: Not on a desktop
- **WHEN** Settings → Appearance → Layout is open with a mouse at 1280 px
- **THEN** there is no Tab bar section

#### Scenario: Older client
- **WHEN** a client that predates this change syncs a stored choice
- **THEN** it shows its own bar and keeps the field unchanged

## MODIFIED Requirements

### Requirement: Primary destination order
Each user SHALL have a synced order of the primary sidebar destinations. Settings → Appearance SHALL list the destinations that can be primary in that order: Inbox, Today, Upcoming, Anytime, Calendar and Views, and the promotable ones with their "Show in sidebar" switch. Each row SHALL have a drag handle and Move up and Move down in its menu, and Alt+↑ and Alt+↓ SHALL move the focused row.

The sidebar SHALL list the primary destinations that are shown in this order:
- destinations missing from it follow in the default order;
- ids a client does not know, and ids of places that are no longer destinations, are ignored and kept.

The order is an additive field of the user's preferences row, separate from the promotion list: written offline through the outbox, converging by last-writer-wins on the whole order, and included in the export. It SHALL apply in every "How you work" mode. Unless the person chose the tab bar's places ("Tab bar places"), on a phone the tab bar lists Inbox, Today and Upcoming in this order, then Projects. The drawer lists the primary destinations in the stored order and does not repeat those the bar holds. The bar reads the stored order from the local preferences row, so it is right offline and follows a reorder from another device after sync.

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
