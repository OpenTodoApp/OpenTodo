## MODIFIED Requirements

### Requirement: Tab bar places
Each user SHALL be able to choose the four places of the phone's tab bar, in order, in Settings → Appearance → Layout under **Tab bar**, shown on a phone, on a touch tablet and in the native frame. Each of the four rows SHALL offer Inbox, Today, Upcoming, Anytime, Calendar, Projects, Notes and Habits (each of the last three only while its feature is on in the current workspace), Search, the person's saved views and their open projects; choosing a place another row holds SHALL swap the two. Each row SHALL have Move up and Move down, and **Reset** SHALL return to the default once the bar differs from it. The tab bar, the touch tablet's rail and the native frames SHALL show the chosen places in that order. Search is not a screen: its tab SHALL open the search palette and is never the current tab, and the touch tablet's rail, which has its own Search button, SHALL leave it out.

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

#### Scenario: Search in the bar
- **WHEN** the person chooses Search in the fourth row of Tab bar on a phone and taps that tab
- **THEN** the search palette opens over the current screen, and the tab is not marked as current
