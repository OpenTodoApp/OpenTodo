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

### Requirement: Native lists on Android
With Native screens on, Inbox, Upcoming, a project in its List layout and a label in the Android app SHALL be native surfaces that show what the phone lists show, in the same order and with the same words: the groups and sections with their headings and counts, the rows with their details, the empty state, Upcoming's week of days under its title (drawn as the phone draws it: fixed circles that stay pinned under the header), each Upcoming day's events, a project's colour, sections, folds and completed tasks, and a label's colour. Rows SHALL behave as in the native Today: complete with a tap on the circle or a swipe right, schedule with a swipe left, the row's actions on a hold (Move to project among them), the task's page on a tap, and Undo; reordering these lists stays in the web list. Folding a section SHALL be stored where the web list stores it. Every change SHALL be an intent the web app applies through its own operations, offline included. Lists in other layouts and the other lists stay web pages inside the native frame.

#### Scenario: Complete in the Inbox
- **WHEN** the person swipes a task to the right in the native Inbox
- **THEN** the row leaves, a message offers Undo, and the laptop shows the task completed after the next sync

#### Scenario: Upcoming's week
- **WHEN** Upcoming lists five tasks tomorrow and one on the third day, and the person taps the third day
- **THEN** tomorrow and the third day show one dot each, the other days none; the third day is marked in the accent and the list scrolls until its heading is just under the week, which stays pinned under the header while the list scrolls

#### Scenario: A day with nothing planned
- **WHEN** the person taps a day of Upcoming's week without tasks
- **THEN** the day is marked, "Nothing planned" shows under the week and the list does not move

#### Scenario: A folded section
- **WHEN** the person folds the section "Later" of a project in the native list
- **THEN** its rows hide at once, the heading keeps its count, and the section is still folded the next time the project opens on this phone, natively or in the web list

#### Scenario: Move to a project
- **WHEN** the person holds a row in the native Inbox and chooses Move to project, then picks "Home"
- **THEN** the project picker of the web app opens over the list, the task moves to Home with Undo, and the row leaves the Inbox

#### Scenario: A board
- **WHEN** a project is shown as a board
- **THEN** its web board shows inside the native frame, and switching it back to List shows the native list

## REMOVED Requirements

### Requirement: Tab names share one size
**Reason**: The tabs are icons (calm-mobile D2); the names are only their spoken names, so there is no size to share.
**Migration**: None; each tab keeps its name for TalkBack and VoiceOver.
