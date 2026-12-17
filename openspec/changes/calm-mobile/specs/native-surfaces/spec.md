## MODIFIED Requirements

### Requirement: The native frame on Android phones
With Native screens on, the Android app SHALL draw the phone's tab bar, its add button and the navigation between screens natively, around the web pages, below 600 dp of window width. The tab bar SHALL behave as `app-shell` "Phone navigation" specifies: the destinations in the person's order, then Projects, as icons with the current one in the accent on a raised pill, the counts on Inbox and Today, the holds, the minimising while scrolling and none of it under reduced motion. Search is in the page's own header. A web app that does not say its bar ends with Projects SHALL get Search in that place, as it has no Search of its own; the frame SHALL send the Projects tab only to a web app that said so. Opening a deeper page SHALL push a screen with the platform's transition, and the system back gesture, the predictive back preview and the left-edge swipe on a pushed page SHALL return to the previous screen. At a tab's root the left-edge swipe SHALL open the menu drawer. Every web page SHALL keep its content, its header, its sheets and its dialogs. The frame writes no data. Offline the frame works fully, because it shows the web app's pages and the counts computed from local data.

#### Scenario: Projects in the bar
- **WHEN** Native screens is on and the person taps Projects in the tab bar
- **THEN** the Projects screen shows and the Projects tab is marked, as it stays on a project's page

#### Scenario: An older server
- **WHEN** the app shows the web app of a server from before Projects was a tab
- **THEN** the bar ends with Search, which opens search as before

#### Scenario: Switch tabs
- **WHEN** Native screens is on and the person taps Upcoming in the tab bar on Today
- **THEN** Upcoming shows without a web transition, and the tab bar does not redraw or move

#### Scenario: Predictive back
- **WHEN** the person opens a task from Today and starts the system back gesture
- **THEN** Today's previous screen shows behind the task page as the gesture moves, and releasing returns to Today with the task page gone

#### Scenario: Drawer at a root
- **WHEN** the person swipes right from the left edge on Today
- **THEN** the menu drawer opens, as it does without the frame

#### Scenario: The last row stays readable
- **WHEN** a list of twenty tasks is scrolled to its end with the frame
- **THEN** the last row's title and details are above the native tab bar and the add button

#### Scenario: A tablet window
- **WHEN** the app's window is 700 dp wide with Native screens on
- **THEN** the app shows the tablet layout of "Native screens on Android tablets"

### Requirement: Native screens on Android tablets
With Native screens on, the Android app SHALL draw the native set of the phone (Today, Inbox, Upcoming, a project in its List layout, a label and quick add) in a window of 600 dp or wider, laid out as the web app's touch tablet layout (calm-mobile D5): a floating rail of icons at the leading edge (menu, Search, the three lists, Projects, add), the list beside it, and a task opened from a native list in a floating panel at the trailing edge over the list. The menu button SHALL open the native sidebar as a drawer over the content, which lists the same destinations, favourites, projects, labels and filters as the web sidebar, in the same order, with the same counts and folds, and SHALL open the web sidebar's dialogs for editing it; choosing an entry, tapping outside or going back closes it. The list under the panel keeps its scroll and marks the open row; tapping outside the panel or going back closes it. A hardware keyboard SHALL move through, open and complete the rows of a native list with the arrow keys, Enter and Space, and every other key SHALL reach the web app's shortcuts. Rotating, folding, unfolding or resizing the window SHALL keep the route, the open task and the list's scroll. The frame writes no data. Offline it works fully, as the phone frame does, and an encrypted account that is locked shows the sidebar's destinations and counts without project or label names.

#### Scenario: A tablet in landscape
- **WHEN** Native screens is on, the window is 1280 dp wide, and the person taps a task in the native Inbox
- **THEN** the task page floats at the trailing edge over the Inbox, the rail stays at the leading edge, and the Inbox keeps its scroll with the task's row marked

#### Scenario: The menu
- **WHEN** the person taps the menu button on the rail and then a project in the drawer
- **THEN** the sidebar slides in over the content, and choosing the project closes it and shows the project

#### Scenario: Unfolding a foldable
- **WHEN** the person reads a task pushed over the native Inbox on a folded phone 412 dp wide, then unfolds it to 600 dp or more
- **THEN** the rail appears, the Inbox shows beside it at the same scroll, and the same task floats in the panel with its page as it was

#### Scenario: The keyboard
- **WHEN** a native Today has focus and the person presses Down twice, then Space, then `q`
- **THEN** the focus moves to the second row, that task completes with Undo, and the quick-add sheet opens as the web shortcut does

#### Scenario: Same as the web sidebar
- **WHEN** the person turns Native screens off and on again on a tablet and opens the menu
- **THEN** the drawer lists the same entries, in the same order, with the same counts and folded groups

## REMOVED Requirements

### Requirement: Tab names share one size
**Reason**: The tabs are icons (calm-mobile D2); the names are only their spoken names, so there is no size to share.
**Migration**: None; each tab keeps its name for TalkBack and VoiceOver.
