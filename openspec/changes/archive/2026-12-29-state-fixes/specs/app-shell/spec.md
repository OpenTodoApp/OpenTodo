## MODIFIED Requirements

### Requirement: Notification bell marker
The notification bell in the sidebar footer SHALL be shown only once the device's notification cache holds at least one notification, read or unread; before that, and while the cache is being read, the footer SHALL have no bell, and once shown it SHALL stay (bell-when-needed). The bell SHALL show one dot in the accent colour while any notification is unread, never a filled count, and nothing with none; its accessible name SHALL state the number ("Notifications, 2 unread"). The mark is read from the local notification cache, so it is correct offline and changes with every sync; nothing is written for it.

#### Scenario: One notification
- **WHEN** one unread notification arrives on sync
- **THEN** the bell shows a dot in the accent colour and no number, and its accessible name is "Notifications, 1 unread"

#### Scenario: Several notifications
- **WHEN** a third unread notification arrives
- **THEN** the bell still shows one accent dot and no number, never red, its accessible name is "Notifications, 3 unread", and reading the first one changes the name to "Notifications, 2 unread"

#### Scenario: Nothing has reached the device
- **WHEN** a person who works alone opens the app on an account that never received a notification
- **THEN** the sidebar footer has no bell, and when the first notification arrives on sync the bell appears with its dot and stays after it is read

### Requirement: Phone navigation
Below 768 px the shell SHALL show a bottom tab bar with four places: the ones the person chose (`appearance-preferences` "Tab bar places"), else Inbox, Today and Upcoming in the user's primary destination order (`appearance-preferences` "Primary destination order"), then Projects. With nothing stored that is Inbox, Today, Upcoming and Projects. The bar SHALL hold exactly four places. A place is current on its own screen; Projects is also current on any project, Calendar in each of its modes. Each tab SHALL show only its icon, with its name as its accessible name. Search SHALL sit at the top-left of the bar of the four tab screens, beside the menu button, and SHALL open the search palette. The phone drawer opens from the shell bar's menu button (see "Phone drawer"). The bar SHALL float as a rounded capsule inset from the sides and above the bottom safe area, with the content scrolling on under it. The bar SHALL mark the current tab with its icon in the accent on a raised pill, and a round add button beside the bar's end, at its height, SHALL open quick add as a bottom sheet with the keyboard up; where the button is not offered the bar SHALL take its place. The bar and the button SHALL hide while a sheet is open and on the task page, which has its own bar with Back and the task's menu; the next and previous task are items of that menu. Tabs SHALL be at least 48 px tall and SHALL respect the bottom safe area. Every list SHALL reserve the bar's and the button's footprint under its last row, so neither covers a row or its metadata at the end of the list. The bar and the button SHALL stay in place while the content scrolls, at full size, without moving or animating. The Inbox and Today tabs SHALL show their open counts, wherever they sit in the bar, the numbers the drawer shows, on the tab's icon, hidden at zero and on the current tab, whose screen already shows its tasks, and the count SHALL be part of the tab's accessible name while it shows. The content scrolling under the bar SHALL fade into the page's background behind it, so a row's text does not show through the bar. A hold on the Today tab SHALL open the first open task due today at a time still ahead (Today itself when there is none), and a hold on the Inbox tab SHALL open the Inbox with quick add open; a tap keeps its meaning. A tab of another place SHALL open that place. Tapping Projects SHALL return to the project last shown this visit when another screen is current; from a project, or after the top-level Projects page was last shown, it SHALL open that page. The remembered screen lasts for the visit only and is never synced. This is presentation only; every action behind the bar and the button is the same local operation offline.

#### Scenario: Two taps to any primary view
- **WHEN** the user is in a project on a phone and taps Today in the bar
- **THEN** Today opens without the drawer

#### Scenario: Four tabs
- **WHEN** the Inbox is open on a 390 px phone and the user has never reordered destinations
- **THEN** the tab bar shows the icons of Inbox, Today, Upcoming and Projects in that order, and only the Inbox icon is in the accent, on a raised pill

#### Scenario: Tab order follows the sidebar
- **WHEN** the user moved Today above Inbox in Settings → Appearance and opens the app on a 390 px phone
- **THEN** the tab bar shows Today, Inbox, Upcoming and Projects, and Projects is last

#### Scenario: Add from anywhere
- **WHEN** the user taps the add button beside the tab bar in Upcoming
- **THEN** quick add opens as a bottom sheet with its field focused and the Upcoming default date applied, and the list stays visible above the keyboard

#### Scenario: The last row is readable
- **WHEN** a list of twenty tasks is scrolled to its end on a 390×844 phone
- **THEN** the last row's title and metadata are fully visible above the tab bar and the add button, and nothing is under either

#### Scenario: The bar minimises while reading
- **WHEN** the user scrolls a long list down by 300 px on a phone
- **THEN** the tab bar does not minimise: it keeps its full height, and the add button stays in its place beside it

#### Scenario: Reduced motion keeps the bar
- **WHEN** reduced motion is requested and the user scrolls a long list down
- **THEN** the tab bar and the add button do not move

#### Scenario: The bar floats over the list
- **WHEN** a long list is open on a 390×844 phone and the user scrolls it
- **THEN** the rows pass under the tab bar, which keeps 8 px between itself and the bottom safe area and 12 px from each side, and the add button sits at the bar's end on the same baseline

#### Scenario: Counts on the tabs
- **WHEN** the Inbox has 5 open tasks and Today 3 on a phone, and Upcoming is open
- **THEN** the Inbox and Today tabs each show one accent dot on their icons, never a filled count, and their accessible names include the counts ("Inbox, 5 tasks")

#### Scenario: Hold Today
- **WHEN** the person holds the Today tab for half a second at 10:00 while "Send the invoice" is the first open task due today at a time after 10:00
- **THEN** the page of "Send the invoice" opens

#### Scenario: The current tab has no count
- **WHEN** Today is open on a phone with five open tasks in the Inbox and three for today
- **THEN** the Inbox tab shows 5 and the Today tab shows no count

#### Scenario: Search from a tab screen
- **WHEN** Today is open on a phone and the user taps Search at the top-left
- **THEN** the search palette opens

#### Scenario: Projects stays current inside a project
- **WHEN** the user opens a project from the Projects tab on a phone
- **THEN** the Projects tab is still marked current

#### Scenario: Projects returns to the project last shown
- **WHEN** the user opens a sub-project from Projects on a phone, taps Today, then taps Projects
- **THEN** the sub-project's task view opens again

#### Scenario: Projects from a project
- **WHEN** a project is open on a phone and the user taps Projects
- **THEN** the top-level Projects page opens, and after Today the tab returns to that page

#### Scenario: Calendar in the bar
- **WHEN** the person chose Inbox, Today, Calendar and Projects as the tab bar's places and taps the third tab on a 390 px phone
- **THEN** the calendar opens in the mode last used, and its tab is marked current

#### Scenario: A saved view in the bar
- **WHEN** the person put the saved view "Next few days" in the bar's fourth place and opens the app on a phone
- **THEN** the bar shows Inbox, Today, Upcoming and the saved view's icon named "Next few days", and a tap opens that view
