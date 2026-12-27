# native-surfaces Specification

## Purpose
Defines native surfaces: screens and watch views that the Android and iOS apps draw natively from views the web app computes. It covers the guarantees every such surface keeps: one engine, intents only, a web fallback, the account's theme and accessibility, encrypted accounts, device checks and promotion to default.

## Requirements

### Requirement: Native rows and controls look like the phone's
A native surface SHALL draw tasks, groups, empty lists, sheets, page headers, the undo message and pull to sync as the phone screens do: the same row anatomy (the priority circle in the priority's colour with P1 and P2 filled, the title on up to two lines, the details line with the overdue tone, at least 44 points of height), the same group headers and their actions, the same card radius, the same clear-then-frosted page header with the accent light behind the title, the same press feedback that waits 60 ms and never shows during a scroll, and the same haptic kinds. Completing a task SHALL fill the circle with the phone's motion and haptic, and without movement under reduced motion. The texts, colours as theme roles and accessible names SHALL come from the view. This is presentation only and changes no data.

#### Scenario: Side by side
- **WHEN** the same Today is drawn by the native surface and by the phone screen at the same width, theme and text size
- **THEN** each row shows the same circle colour and fill, the same title lines, the same details and the same group headers

#### Scenario: Largest text size
- **WHEN** the device uses the largest accessibility text size
- **THEN** each row grows to fit its title and details, nothing is cut off, and every control stays reachable

### Requirement: The account's theme reaches native code
A native surface SHALL draw with the colour roles of the account's current theme for the current light or dark side, as the web app resolves them (including colours adapted for contrast), with the account's typeface. The app SHALL keep the last theme it received, so a cold start draws in it before the web app is ready, and SHALL use OpenTodo Light and Dark when it has never received one. A theme chosen on any device SHALL reach the surface after the next sync, offline included once synced. The theme is a copy of an already-synced preference and adds no data.

#### Scenario: A user theme
- **WHEN** the person made their own theme in the editor on the laptop and chose it, and the phone syncs
- **THEN** the native surfaces draw in that theme's colours, like the web screens

#### Scenario: Cold start
- **WHEN** the app starts with Gruvbox Dark chosen and the web app has not loaded yet
- **THEN** the first native frame is drawn in Gruvbox Dark, not in the default theme

### Requirement: The native frame on Android phones
With Native screens on, the Android app SHALL draw the phone's tab bar, its add button and the navigation between screens natively, around the web pages, below 600 dp of window width. The tab bar SHALL behave as `app-shell` "Phone navigation" specifies: the four places of the bar, as icons with the current one in the accent on a raised pill, the counts on Inbox and Today, the holds, and the bar and the add button staying in place while the page scrolls. Search is in the page's own header. A web app that does not say its bar ends with Projects SHALL get Search in that place, as it has no Search of its own; the frame SHALL send the Projects tab only to a web app that said so. Opening a deeper page SHALL push a screen with the platform's transition, and the system back gesture, the predictive back preview and the left-edge swipe on a pushed page SHALL return to the previous screen. At a tab's root the left-edge swipe SHALL open the menu drawer. Every web page SHALL keep its content, its header, its sheets and its dialogs. The frame writes no data. Offline the frame works fully, because it shows the web app's pages and the counts computed from local data.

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

#### Scenario: The person's places
- **WHEN** Native screens is on and the person chose Inbox, Today, Calendar and a saved view as the bar's places
- **THEN** the native bar shows those four icons, the saved view's tab opens the view, and it is marked current while the view is open

### Requirement: The Native screens setting
The Android app, and the iOS app once it has the frame, SHALL offer **Native screens** in Settings → Appearance when the app and the web app both support the native frame. It SHALL be on unless the person turned it off, on a new install and on an update alike, and SHALL never change a value the person set. It SHALL apply at once without a reload of the data, keeping the current route. It SHALL be stored on the device only and never synced. With it off, the app SHALL behave exactly as before this capability.

#### Scenario: Turn it on
- **WHEN** the person turns Native screens on in Settings
- **THEN** the native tab bar appears, Settings stays open as a page in the frame, and Back returns to the screen before Settings

#### Scenario: A new install
- **WHEN** the person installs the app and signs in for the first time
- **THEN** the native frame, Today and the lists show without visiting Settings

#### Scenario: Turned off before
- **WHEN** the person had turned Native screens off and updates the app
- **THEN** it stays off

#### Scenario: Not offered
- **WHEN** the app runs against a server whose web app does not support the frame
- **THEN** Settings → Appearance shows no Native screens setting

### Requirement: Native Today on Android
With Native screens on, Today in the Android app SHALL be a native surface that shows what the phone Today shows (`phone-ui` "Today at a glance", "A calm Today on a phone", "A quieter Today and Upcoming on a phone" and "Phone details that say a thing once"): the tiles, the Earlier group with its Reschedule action, the day's groups, today's events, Done today when it is shown, and the empty state, in the same order and with the same words. A row SHALL complete with a tap on its circle or a swipe to the right, SHALL offer scheduling with a swipe to the left, SHALL show its actions in a menu on a hold, SHALL be reordered by a drag where the phone allows it, and SHALL open the task's page on a tap. Every change SHALL be an intent the web app applies through its own operations with Undo, as the phone's actions are. Offline, the changes are stored as operations and synced with the next sync, and they converge through the op log like the phone's.

#### Scenario: Complete by swipe
- **WHEN** the person swipes "Water the plants" to the right in the native Today
- **THEN** the circle fills, the row leaves, a message offers Undo, and the laptop shows the task completed after the next sync

#### Scenario: Reschedule the late tasks
- **WHEN** the person taps Reschedule on the Earlier group and chooses Tomorrow
- **THEN** every task of the group moves to tomorrow through the web app, the group leaves, and Undo puts them back

#### Scenario: Undo
- **WHEN** the person completes a task and taps Undo in the message
- **THEN** the task is open again, in its place, as Undo does on the phone screen

#### Scenario: A repeating task
- **WHEN** the person completes a task that repeats every Monday
- **THEN** it moves to next Monday, as on the phone screen

#### Scenario: Open a task
- **WHEN** the person taps a row
- **THEN** the task's page opens as a page of the app, and Back returns to the native Today at the same scroll position

### Requirement: Parts of Today that open the web page
The native Today SHALL show the briefing, the habits, the away notice, Close the day, Log a win and the planned and tracked totals as compact cards with the summary the web app gives, exactly when the phone Today shows them, and a tap on a card SHALL open the matching page or sheet of the app. Choosing Select in Today's menu SHALL show the web Today in selection mode until selection ends. Nothing of the phone Today SHALL be out of reach. This is presentation only.

#### Scenario: Habits
- **WHEN** two of four habits are done today
- **THEN** the habits card says so, and a tap opens the habits strip's page, where a check-in works as before

#### Scenario: Select
- **WHEN** the person chooses Select in the native Today's menu
- **THEN** the web Today shows in selection mode, and ending the selection returns to the native Today

### Requirement: Today opens at once
The native Today SHALL keep its last content on the device under the same rules and protection as the widget publication, and SHALL draw it on a cold start before the web app is ready, then replace it with the live content without a jump. Changes made before the web app is ready SHALL be applied once it is, in order, once. For an encrypted account, no content SHALL be kept or drawn while the account is locked.

#### Scenario: Cold start
- **WHEN** the person opens the app after a night, with Native screens on
- **THEN** yesterday's last Today shows at once, and today's content replaces it as soon as the web app has computed it

#### Scenario: Complete during the start
- **WHEN** the person completes a task in the first second after opening the app
- **THEN** the row leaves at once, and the task is completed once, when the web app is ready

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

### Requirement: Moving between native lists is instant
Moving between native lists by the tab bar or the drawer SHALL draw the list's last content at once when the app has shown it before in this run, and replace it with the live content without a jump. A cold start SHALL draw the last native list left, under the rules of "Today opens at once": kept under the widget rules, drawn only for the same server and app build, never for an encrypted account, and Today only on the day it was kept.

#### Scenario: Back to the Inbox
- **WHEN** the person goes from the native Inbox to Today and back to the Inbox
- **THEN** the Inbox's rows show in the first frame, and a task added meanwhile on the laptop appears once the live list arrives

#### Scenario: Cold start on a project
- **WHEN** the person leaves the app on the native list of the project "Home", with "Last used" as the start view, and opens it again
- **THEN** the project's rows are the first thing drawn

### Requirement: Native quick add on Android
With Native screens on, the frame's add button and the Inbox hold SHALL open a native quick-add sheet on Android. The sheet SHALL:
- rise with the keyboard;
- tint the recognised words and show the chips as the person types;
- offer date, priority, project and label menus that insert the web app's tokens;
- add the task through the web app;
- stay open and empty for the next task.

The words, chips and tokens SHALL come from the web app. The add button in Notes and the parts the native sheet does not offer (notes, voice, files, Log a win) SHALL keep the web sheet, which "More options" opens with the line as typed.

#### Scenario: Add from a native list
- **WHEN** the person taps the add button over the native Today and types "Water the plants"
- **THEN** the sheet is up with the keyboard, send adds the task for today, the toast offers Undo, and the field is empty and focused

#### Scenario: A tool inserts a token
- **WHEN** the person opens Project in the tool row and picks "Home"
- **THEN** the project's token goes in the line, in place of the project the line named if any, and the Home chip appears

#### Scenario: More options
- **WHEN** the person types "Plan the trip" and chooses More options
- **THEN** the web sheet opens with "Plan the trip" in its field

### Requirement: Native lists offer what the phone's lists offer
With Native screens on, the native lists on Android SHALL offer:
- the Inbox's Process while the Inbox holds tasks;
- a chevron that folds and opens a row's subtasks, where the list nests them;
- a project's dot and its header line (progress, members, Read-only, In maintenance);
- a "+" on each section the person can add to, opening the native quick-add sheet for that section;
- Display options in the header's menu;
- a project's other layouts in its menu.

The words, the folds and what each does SHALL come from the web app.

#### Scenario: Process from the native Inbox
- **WHEN** the native Inbox holds three tasks and the person taps Process
- **THEN** triage opens, as it does from the web Inbox

#### Scenario: A fold both lists share
- **WHEN** the person folds a parent's subtasks in a native project list and then opens the same project with Native screens off
- **THEN** the web list shows the parent folded

#### Scenario: Add to a section
- **WHEN** the person taps "+" on the section "Errands" of the native project "Home" and adds "Buy stamps"
- **THEN** "Buy stamps" is in "Home", in "Errands"

#### Scenario: Another layout
- **WHEN** the person chooses Board from a native project's menu
- **THEN** the project's board shows, and the web project page shows it as a board too

### Requirement: The native quick-add sheet tints and suggests as the web sheet
The native quick-add sheet SHALL:
- tint each recognised part of the line in its chip's colour;
- offer dashed Project and Label chips while the line names neither, each opening its tool.

A keystroke SHALL redraw the field once, and the preview that follows it SHALL redraw the field once more.

#### Scenario: Colours per kind
- **WHEN** the person types "Call Sam tomorrow p1 #Home"
- **THEN** "tomorrow", "p1" and "#Home" are tinted in the colours of their date, priority and project chips

#### Scenario: A dashed Project chip
- **WHEN** the line is "Call Sam" and the person taps the dashed Project chip
- **THEN** the project menu opens, and choosing "Home" puts its token in the line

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

### Requirement: The watch complication as a dial
The Apple Watch SHALL offer two complications. **Today**: in a round slot one number in a ring, the minutes to the next task with a time while it is less than an hour away (the ring closing as it nears), otherwise the number of tasks left today with the ring at the share done, and a tick once nothing is left; no hands and no words in that slot. Rectangular (the minutes to the next task, its title and the line of the day), inline (the minutes and the title) and corner (the minutes) stay as before. The times SHALL come from the phone with the rows the watch already receives. **Add task** (round and corner): a + that opens the watch app on a new task, taken by dictation, scribble or keyboard and sent to the phone as the watch's own + sends it. The complications SHALL never sync or call the server, and while the phone's account is locked Today SHALL show today's count without any title.

#### Scenario: The next task on the wrist
- **WHEN** the next task "Send the invoice" is at 11:00 and it is 10:41
- **THEN** the rectangular complication shows "in 19 min", "Send the invoice" and the line of the day with the 11:00 dot filled
- **AND** the round complication shows `19′` with its ring about two thirds closed

#### Scenario: No task within the hour
- **WHEN** three tasks are left today and none has a time in the next hour
- **THEN** the round complication shows `3` in the day's ring

#### Scenario: Add by voice
- **WHEN** the person taps the Add task complication, then the button, and says "Call Marco tomorrow at 9"
- **THEN** the phone adds the task as quick add reads it, due tomorrow at 09:00, also when the watch was not reachable at that moment (the request waits and is applied once)

#### Scenario: Locked
- **WHEN** the phone's encrypted account is locked
- **THEN** the complication shows today's count and no title
