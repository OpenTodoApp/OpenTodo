## MODIFIED Requirements

### Requirement: The native frame on Android phones
With Native screens on, the Android app SHALL draw the phone's tab bar, its add button and the navigation between screens natively, around the web pages, below 600 dp of window width. The tab bar SHALL behave as `app-shell` "Phone navigation" specifies: the four places of the bar, as icons with the current one in the accent on a raised pill, the counts on Inbox and Today, the holds, and the bar and the add button staying in place while the page scrolls. Search is in the page's own header. A web app that does not say its bar ends with Projects SHALL get Search in that place, as it has no Search of its own; the frame SHALL send the Projects tab only to a web app that said so. Opening a deeper page SHALL push a screen with the platform's transition, and the system back gesture from the right edge and its predictive preview SHALL return to the previous screen. A drag from the left SHALL pull the menu drawer in on every page, as `native-shells` "The drawer follows the finger in the Android app" specifies; with a web app that does not know the drag, a swipe within 20 pixels of the left edge SHALL return to the previous screen on a pushed page and open the drawer at a tab's root. Every web page SHALL keep its content, its header, its sheets and its dialogs. The frame writes no data. Offline the frame works fully, because it shows the web app's pages and the counts computed from local data.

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
- **WHEN** the person opens a task from Today and starts the system back gesture from the right edge
- **THEN** Today's previous screen shows behind the task page as the gesture moves, and releasing returns to Today with the task page gone

#### Scenario: Drawer at a root
- **WHEN** the person swipes right from the left edge on Today
- **THEN** the menu drawer comes in under the finger, as it does without the frame

#### Scenario: The last row stays readable
- **WHEN** a list of twenty tasks is scrolled to its end with the frame
- **THEN** the last row's title and details are above the native tab bar and the add button

#### Scenario: A tablet window
- **WHEN** the app's window is 700 dp wide with Native screens on
- **THEN** the app shows the tablet layout of "Native screens on Android tablets"

#### Scenario: The person's places
- **WHEN** Native screens is on and the person chose Inbox, Today, Calendar and a saved view as the bar's places
- **THEN** the native bar shows those four icons, the saved view's tab opens the view, and it is marked current while the view is open
