## ADDED Requirements

### Requirement: Native screens on Android tablets
With Native screens on, the Android app SHALL draw a native sidebar and the native set of the phone (Today, Inbox, Upcoming, a project in its List layout, a label and quick add) in a window of 600 dp or wider, laid out as the web app's tablet layout is at the same width: from 600 dp the sidebar beside the content, and from 900 dp the sidebar, the list and the open task side by side. The sidebar SHALL list the same destinations, favourites, projects, labels and filters as the web sidebar, in the same order, with the same counts and folds, and SHALL open the web sidebar's dialogs for editing it. A task opened from a native list at 900 dp or wider SHALL show in a detail pane beside the list, which keeps its scroll and marks the open row. A hardware keyboard SHALL move through, open and complete the rows of a native list with the arrow keys, Enter and Space, and every other key SHALL reach the web app's shortcuts. Rotating, folding, unfolding or resizing the window SHALL keep the route, the open task and the list's scroll. The frame writes no data. Offline it works fully, as the phone frame does, and an encrypted account that is locked shows the sidebar's destinations and counts without project or label names.

#### Scenario: A tablet in landscape
- **WHEN** Native screens is on, the window is 1280 dp wide, and the person taps a task in the native Inbox
- **THEN** the sidebar, the Inbox and the task page are side by side, and the Inbox keeps its scroll with the task's row marked

#### Scenario: Unfolding a foldable
- **WHEN** the person reads a task pushed over the native Inbox on a folded phone 412 dp wide, then unfolds it to 900 dp or more
- **THEN** the sidebar appears, the Inbox shows beside it at the same scroll, and the same task shows in the detail pane with its page as it was

#### Scenario: The keyboard
- **WHEN** a native Today has focus and the person presses Down twice, then Space, then `q`
- **THEN** the focus moves to the second row, that task completes with Undo, and the quick-add sheet opens as the web shortcut does

#### Scenario: Same as the web sidebar
- **WHEN** the person turns Native screens off and on again on a tablet
- **THEN** the sidebar lists the same entries, in the same order, with the same counts and folded groups, and no pane moves

## MODIFIED Requirements

### Requirement: The native frame on Android phones
With Native screens on, the Android app SHALL draw the phone's tab bar, its add button and the navigation between screens natively, around the web pages, below 600 dp of window width. The tab bar SHALL behave as `app-shell` "Phone navigation" specifies: the destinations in the person's order with Search last, the counts on Inbox and Today, the holds, the minimising while scrolling and none of it under reduced motion. Opening a deeper page SHALL push a screen with the platform's transition, and the system back gesture, the predictive back preview and the left-edge swipe on a pushed page SHALL return to the previous screen. At a tab's root the left-edge swipe SHALL open the menu drawer. Every web page SHALL keep its content, its header, its sheets and its dialogs. The frame writes no data. Offline the frame works fully, because it shows the web app's pages and the counts computed from local data.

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

