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
With Native screens on, Inbox, Upcoming, a project in its List layout and a label in the Android app SHALL be native surfaces that show what the phone lists show, in the same order and with the same words: the groups and sections with their headings and counts, the rows with their details, the empty state, Upcoming's week of days under its title (drawn as the phone draws it: fixed circles that stay pinned under the header), each Upcoming day's events, a project's colour, sections, folds and completed tasks, and a label's colour. Rows SHALL behave as in the native Today: complete with a tap on the circle or a swipe right, schedule with a swipe left, the row's actions on a hold (Move to project among them), reorder by a hold and a move as "Native lists reorder by a drag" says, the task's page on a tap, and Undo. Folding a section SHALL be stored where the web list stores it. Every change SHALL be an intent the web app applies through its own operations, offline included. Lists in other layouts and the other lists stay web pages inside the native frame.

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

### Requirement: The bar on the side on iPhone Duo
With Native screens on, the iOS app SHALL draw its tab bar (as an upright strip, Add at its foot) and its tablet rail on the edge iOS keeps for an app's bars when iOS names one, with a task's panel beside the rail. The tab bar on the side SHALL stand in the system's own column on that edge, under the status bar. On an iPhone's inner display held upright the rail SHALL lie along the bottom. Elsewhere the bar stays at the bottom and the rail on the left. Presentation only, offline; folding or rotating keeps the route and scroll.

#### Scenario: Closed
- **WHEN** Native screens are on and the person opens OpenTodo on an iPhone Duo's outer display
- **THEN** the four tabs and Add stand in a strip on the right edge and the list fills the rest

#### Scenario: Closed, the bar under the status bar
- **WHEN** Native screens are on and the person opens Projects on an iPhone Duo's outer display, where the time and battery stand in a column on the right edge
- **THEN** the tabs and Add stand in that same column, under the time and battery, and the page reaches that column, without a second strip beside it

#### Scenario: Open and held sideways
- **WHEN** the person unfolds the iPhone Duo and holds it sideways
- **THEN** the rail is on the right edge, and a task opened from Today floats beside it

#### Scenario: Open and held upright
- **WHEN** the person holds the unfolded iPhone Duo upright
- **THEN** the rail lies along the bottom of the display

#### Scenario: Other devices
- **WHEN** the person uses an iPad or another iPhone
- **THEN** the bar and the rail are where they were

### Requirement: The native frame on iPhone
With Native screens on, the iPhone app on iOS 17 or later SHALL draw the phone's tab bar, its add button and the navigation between screens natively, around the web pages. The tab bar SHALL behave as `app-shell` "Phone navigation" specifies and as the Android frame draws it: the destinations in the person's order with Search last, the counts on Inbox and Today, the holds, minimising while scrolling, and none of that movement under Reduce Motion. Opening a deeper page SHALL push a screen with the iOS slide. On a pushed page, the left-edge swipe SHALL follow the finger and return to the previous screen when released far enough. At a tab's root it SHALL open the menu drawer. Every web page SHALL keep its content, its header, its sheets and its dialogs. On iPad and on iOS 16 the app SHALL show the web screens as without the frame. The frame writes no data and works fully offline.

#### Scenario: Back by swiping
- **WHEN** the person opens a task from Today and swipes from the left edge past half the screen
- **THEN** the task page follows the finger over Today's previous screen, and on release Today shows with the task page gone

#### Scenario: Drawer at a root
- **WHEN** the person swipes right from the left edge on Today
- **THEN** the menu drawer opens, as it does without the frame

#### Scenario: Switch tabs
- **WHEN** Native screens is on and the person taps Upcoming in the tab bar on Today
- **THEN** Upcoming shows without a web transition, and the tab bar does not redraw or move

#### Scenario: An iPad
- **WHEN** the app runs on an iPad with Native screens on
- **THEN** the app shows the web screens as without the frame

### Requirement: Native lists on iPhone
With Native screens on, Inbox, Upcoming, a project in its List layout and a label in the iPhone app on iOS 17 or later SHALL be native surfaces inside the native frame that show and do what the native lists on Android show and do: the groups and sections with their headings and counts, the rows with their details, the empty state, Upcoming's week and each day's events, a project's colour, dot, header line, sections, folds and completed tasks, a label's colour, the Inbox's Process, a parent's fold for its subtasks, and Display options and a project's layouts in the menu. Rows SHALL behave as in the native Today on iPhone, with Move to project in the hold menu. Every change SHALL be an intent the web app applies through its own operations. Moving between native lists SHALL draw a list shown before in this run at once, and a cold start SHALL draw the last native list left, under the rules of "Today opens at once". Lists in other layouts and the other lists stay web pages inside the native frame.

#### Scenario: Upcoming's week on iPhone
- **WHEN** Upcoming lists five tasks tomorrow and one on the third day, and the person taps the third day's pill on iPhone
- **THEN** tomorrow's pill shows three dots, the third day's one, the other days none, and the list scrolls to the third day

#### Scenario: Back to the Inbox on iPhone
- **WHEN** the person goes from the native Inbox to Today and back to the Inbox on iPhone
- **THEN** the Inbox's rows show in the first frame, then the live list

#### Scenario: A board on iPhone
- **WHEN** the person chooses Board from a native project's menu on iPhone
- **THEN** the project's web board shows inside the native frame

### Requirement: Native quick add on iPhone
With Native screens on, the frame's add button, the Inbox hold and a section's "+" in a native list SHALL open a native quick-add sheet on iPhone with iOS 17 or later, which shows and does what the native sheet on Android does: it rises with the keyboard, tints the recognised words in their chips' colours, shows the chips, misses, dashed dates and dashed Project and Label chips as the person types, offers the date, priority, project and label tools, adds the task through the web app with Undo, and stays open and empty for the next task. The words, chips and tokens SHALL come from the web app. A locked account, a web app without the view and the add button in Notes SHALL open the web sheet, and "More options" SHALL open it with the line as typed.

#### Scenario: Add from a native list on iPhone
- **WHEN** the person taps the add button over the native Inbox on iPhone and types "Call Sam tomorrow p1"
- **THEN** the sheet is up with the keyboard, "tomorrow" and "p1" are tinted with their chips shown, send adds the task, the toast offers Undo, and the field is empty and focused

#### Scenario: A section's "+" on iPhone
- **WHEN** the person taps the "+" of a project's "Errands" section on iPhone and sends "Buy stamps"
- **THEN** the task is added to the project in the "Errands" section

#### Scenario: A locked account on iPhone
- **WHEN** the account is locked and the person taps the add button on iPhone
- **THEN** the web sheet opens and shows the lock

### Requirement: Native Today on iPhone
With Native screens on, Today in the iPhone app on iOS 17 or later SHALL be a native surface inside the native frame that shows and does what the native Today on Android shows and does: the tiles, the cards, the Earlier group with its Reschedule action, the day's groups, today's events, Done today when it is shown, and the empty state, in the same order and with the same words; complete with the circle or a swipe to the right, schedule with a swipe to the left, the row's actions on a hold, reorder by a hold and a move where Today allows it, and the task's page on a tap. Every action SHALL be reachable with VoiceOver without a gesture. Every change SHALL be an intent the web app applies through its own operations with Undo. Sheets, Select and Display options SHALL show the web Today under them, as on Android. On iPad and on iOS 16 Today SHALL stay the web Today.

#### Scenario: Complete by swipe on iPhone
- **WHEN** the person swipes "Water the plants" to the right in the native Today on iPhone
- **THEN** the row leaves with the success haptic, a message offers Undo, and the laptop shows the task completed after the next sync

#### Scenario: VoiceOver
- **WHEN** a VoiceOver user focuses a row and chooses the Schedule action from the rotor
- **THEN** the date sheet opens for that task, as a swipe to the left does

#### Scenario: Cold start on iPhone
- **WHEN** the person opens the app with Native screens on, and the last screen was Today
- **THEN** the last Today shows at once with the tab bar, and the live Today replaces it as soon as the web app has computed it

### Requirement: Native lists keep the web lists' menus
With Native screens on, in the Android and iPhone apps, every native list's header menu SHALL end with More options, which opens over the native screen the menu the same list shows with Native screens off: a project's, a label's or the Inbox's own menu, or Today's or Upcoming's, with every item it holds. Today's menu SHALL offer Display options. Where the person can edit the project, its menu SHALL offer Add a section, and each section heading SHALL have a menu button that opens the web section's menu. While the person types in a field these menus open in the web list (a Rename, a new section's name, a project's note), the native screen SHALL step aside, as it does under a sheet. Every write SHALL be the web menu's own operation, offline included.

#### Scenario: Archive a project from the native list
- **WHEN** the person opens a native project's menu, chooses More options, then Archive
- **THEN** the project's web menu showed over the list, the project is archived, and the laptop shows it archived after the next sync

#### Scenario: Today's briefing
- **WHEN** the person chooses More options in the native Today's menu
- **THEN** the web Today's menu shows, with Hide briefing, Show on a display and the other items it offers with Native screens off

#### Scenario: Rename a section
- **WHEN** the person taps the menu button of the section "Later" in a native project and chooses Rename
- **THEN** the web list shows with the section's name field focused, and after Enter the native list names the section with the new name

#### Scenario: Add a section
- **WHEN** the person chooses Add a section in a native project's menu and types "Errands", then Enter
- **THEN** the project has a section "Errands", in the native list and on the laptop after sync

#### Scenario: A viewer
- **WHEN** the person only views a shared project
- **THEN** its native menu offers More options but not Add a section, and its section headings have no menu button

### Requirement: Native lists move a row into another section by a drag
With Native screens on, in the Android and iPhone apps, a hold and a move SHALL carry a row into another section where the web list's drag carries it: another day of Upcoming, another part of the day in Today with day parts on, another project's group in Today grouped by Project (a project the person may edit), and another section of the Inbox or of a project in its List layout the person may edit. A label's groups, Earlier, Completed, a section's Later group and a sub-project's block SHALL keep their rows. The row SHALL land in the section of the nearest heading or row above it, beside its new neighbours, and SHALL show there at once. The drop SHALL be written as the web list's drop writes it, in one step with Undo: the new day, keeping the time and moving a span whole, and the line's place in the day order; the new part of the day; the new project, without a section; or the new section, the task leaving its parent and going beside its new top-level neighbour, or last in a section that has none. A drop the web app refuses (a timed task into Any time, a series' date already taken, a project the person may not edit, above the first heading) SHALL write nothing, and the row SHALL go back. Offline the change is stored as operations and synced with the next sync. An app or web app from before this change SHALL keep each row in its own section, as before.

#### Scenario: Plan Thursday in Upcoming
- **WHEN** the person holds "Book dentist" on Tuesday in the native Upcoming and moves it under "Call Ada" on Thursday
- **THEN** the row shows on Thursday below "Call Ada", a message says the date changed with Undo, and the web Upcoming shows it on Thursday in the same place after the next sync

#### Scenario: Into the evening
- **WHEN** Today shows its parts of the day and the person drags an untimed task from Morning to Evening
- **THEN** the task moves to Evening, with Undo

#### Scenario: Into another section
- **WHEN** the person drags a project's task under the heading "Later", a section with no tasks
- **THEN** the task moves to Later, last, and the message says "Moved to Later" with Undo

#### Scenario: Into another project's group
- **WHEN** Today is grouped by Project and the person drags a task of Home into Work's group
- **THEN** the task moves to Work, without a section, and takes its place in Today's order

#### Scenario: An older web app
- **WHEN** an app with this change shows a list from a web app before it
- **THEN** no section is marked `across`, each row moves only within its own section, and nothing else is written

### Requirement: Native lists reorder by a drag
With Native screens on, in the Android and iPhone apps, a hold and a move SHALL reorder a row among the rows of its section in Upcoming, the Inbox, a project in its List layout the person may edit, and a label, where the web list lets a drag reorder it: Upcoming's days of the day order, every group of a label, and the Inbox's and the project's own sections (not a sub-project's tasks, a section's Later group or Completed). The drop SHALL be written as the web list's drop writes it, with Undo: Upcoming's day order (the one Today shares), the label's own order, or the task positions of the Inbox and the project, where the task keeps its parent and goes beside a sibling and a list sorted otherwise switches to manual order in the same step. A drop the list cannot write (no sibling beside it, a task outside the order) SHALL write nothing, and the row SHALL go back. Offline the change is stored as operations and synced with the next sync, and it converges through the op log as the web list's drop does. An app that does not send the list with its drop SHALL get lists without a drag, as before.

#### Scenario: Plan tomorrow in Upcoming
- **WHEN** tomorrow lists "Call Ada" above "Book dentist" in the native Upcoming and the person holds "Book dentist" and moves it above "Call Ada"
- **THEN** the rows stay in the new order, a message offers Undo, and Upcoming in the web app shows the same order after the next sync

#### Scenario: A subtask stays under its parent
- **WHEN** the person drags a project's task to just below the first subtask of another task
- **THEN** it goes beside the row above it only if that is its sibling; a top-level task between two subtasks writes nothing and goes back

#### Scenario: An older app
- **WHEN** an app from before this change shows the native Inbox
- **THEN** its rows take no drag, as before, and nothing is written

### Requirement: Native rows follow Show on rows and the row layout
In a native list or the native Today, a task row SHALL show, after the phone row's facts, the task's start, estimate, energy, assignee (in a shared project; "You" for the person) and origin, in the words the web row uses, each left out when the list's Show on rows hides it. In the One line layout the row SHALL show one line of at most four facts. In the Detailed layout the row SHALL show every fact, four to a line, and the first two lines of the task's notes as plain text under the title, read from the notes on the device: nothing for notes the device cannot decrypt, and nothing when Show on rows hides Notes. The web app SHALL send these only to a shell that lists the `row-details` capability; an older shell keeps the phone row's facts.

#### Scenario: The rest of Show on rows
- **WHEN** a task in the native Inbox has a start, an estimate of 90 minutes, deep energy and an origin, and is assigned to the person in a shared project
- **THEN** its row shows after its date "Started …", "1h 30m", "Deep", "You" and the origin's words, in that order, and a screen reader reads them with the row

#### Scenario: Hidden on rows
- **WHEN** the person hides Estimate and Energy under Show on rows for the Inbox
- **THEN** the native rows of the Inbox no longer show the estimate or the energy, and the other facts stay

#### Scenario: Detailed rows show the notes
- **WHEN** a project's rows are Detailed and a task's notes start with a heading and a list
- **THEN** the native row shows the notes as plain text on at most two lines under the title, and every fact under them, four to a line

#### Scenario: One line
- **WHEN** the person switches the list to One line
- **THEN** the native rows show no notes and one line of at most four facts

#### Scenario: Notes the device cannot decrypt
- **WHEN** a task's notes are encrypted with a key this device does not hold
- **THEN** the Detailed row shows no notes, never ciphertext

#### Scenario: An older app
- **WHEN** an app that does not list `row-details` opens a native list
- **THEN** its rows are the phone row's facts only, as before

### Requirement: A native row's hold menu offers the web row's actions
With Native screens on, a hold on a row in a native Today, Upcoming, Inbox, project or label SHALL offer, in this order: Complete, Schedule…, Today unless the task is due today, Tomorrow unless it is due tomorrow, the three priorities, Move up and Move down where the list reorders that row by a drag, Move to project…, More actions… and Delete; a completed row SHALL offer Reopen, More actions… and Delete. More actions… SHALL open the web row's own menu for that task over the native list, with every item the web row's menu has. Move up and Move down SHALL write the order a drag writes in that list, and at the edge of the row's section SHALL change nothing and say so. Every action SHALL be an intent the web app applies through its own operations with Undo.

#### Scenario: Move up without dragging
- **WHEN** the person holds "Call the bank", the second task of today in the native Upcoming, and chooses Move up
- **THEN** it becomes the first task of today, Today shows it first too, and Undo puts it back

#### Scenario: The full menu
- **WHEN** the person holds a row in the native Inbox and chooses More actions…, then Labels
- **THEN** the web row's menu opens over the list and its label picker labels the task

#### Scenario: At the edge
- **WHEN** the person chooses Move up on the first task of a project section
- **THEN** nothing moves and the app says the task is at the edge of its section

#### Scenario: Today for a task due today
- **WHEN** the person holds a task already due today
- **THEN** the menu has Tomorrow and no Today

### Requirement: Repeat from the native task page
With Native screens on, on an iPhone, Repeat on the native task page SHALL open a native menu with the task panel's presets (every day, every weekday, every week on the task's weekday, every month on its day, every year on its date), Doesn't repeat and Custom…, the current choice marked. A read-only or done task shows its rule without the menu.

#### Scenario: Every week
- **WHEN** the person opens Repeat on the task page of a task due on a Thursday and picks Every week on Thursday
- **THEN** the task repeats every Thursday, the row says so, and the toast offers Undo

#### Scenario: Stop repeating
- **WHEN** the person picks Doesn't repeat on a repeating task
- **THEN** the task no longer repeats

#### Scenario: Another rule
- **WHEN** the task repeats every 3 days and the person opens Repeat
- **THEN** Custom… is marked, and picking it opens the web task page

### Requirement: The Repeat menu writes as the task panel
A preset or Doesn't repeat picked in the task page's Repeat menu SHALL be written as the task panel writes it, with its Undo. Custom… SHALL open the web task page. Every word and every rule SHALL come from the web app.

#### Scenario: Undo
- **WHEN** the person picks Every day and then Undo in the toast
- **THEN** the task has its earlier rule again

### Requirement: Reminders from the native task page
With Native screens on, on an iPhone, Reminder on the native task page SHALL open a native menu with the task panel's reminder presets (before the due time and, with a deadline, before the deadline) and Custom…, which opens the web task page. A preset the task already has SHALL be checked. A read-only or done task shows its count without the menu.

#### Scenario: An hour before
- **WHEN** the person opens Reminder and picks 1 hour before
- **THEN** the task has a reminder an hour before its due time, and the menu shows it checked

### Requirement: A checked reminder preset removes it
Picking a checked preset in the task page's Reminder menu SHALL delete that reminder, as Delete reminder in the task panel does. Every word SHALL come from the web app.

#### Scenario: Remove
- **WHEN** the person picks the checked 1 hour before
- **THEN** that reminder is gone and the row's count goes down

### Requirement: The iOS bar in Apple's glass
With Native screens on, on iOS 26 and later the iOS app SHALL draw its tab bar, its add button and its tablet rail in Apple's Liquid Glass, with the add button's glass tinted in the accent and what scrolls under the bar fading into the page's background so no row's text reads through the glass, and SHALL keep everything else the bar does: the places, their order, the counts, the holds, minimising, the side strip and the accessible names. Before iOS 26 the bar SHALL look as it does on Android and the web. Presentation only: no data, works offline.

#### Scenario: iOS 26
- **WHEN** Native screens are on and the person opens Today on an iPhone with iOS 26
- **THEN** the bar and the add button are glass, the page shows through them, and the current place is marked

#### Scenario: Older iOS
- **WHEN** the person uses an iPhone with iOS 18
- **THEN** the bar is the opaque capsule it was before

#### Scenario: Holds stay
- **WHEN** the person holds the Today tab on the glass bar
- **THEN** the first task due today at a time still ahead opens, as before

#### Scenario: A long row under the bar
- **WHEN** a list scrolls a long task title under the glass bar, in light or dark, with Reduce Transparency on or off
- **THEN** the title fades out above the bar and cannot be read through the glass

### Requirement: The native list stays behind the phone drawer
With Native screens on a phone, opening the menu from a native list SHALL keep that native list in view behind the drawer. The page SHALL say when the drawer is the only thing over its list (`covered` with `drawer`, for a shell that lists `frame-drawer`). Meanwhile it SHALL draw only the drawer and its scrim, over a clear background. Anything opened over the drawer SHALL cover the list as any overlay does. Screen readers SHALL read the drawer and not the list behind it.

#### Scenario: Menu from the Inbox
- **WHEN** the person opens the menu from the native Inbox
- **THEN** the drawer opens over the native Inbox, and no web Inbox appears behind it

#### Scenario: A dialog from the drawer
- **WHEN** the person opens Something isn't working from the drawer's footer
- **THEN** the page shows the dialog as before, and the native list steps aside

#### Scenario: An older app
- **WHEN** a shell that does not list `frame-drawer` opens the drawer
- **THEN** the page covers its list as before

### Requirement: The phone drawer in the Android app
With Native screens on, opening the menu on an Android phone SHALL leave the app's tab bar and add button in place behind the drawer and its scrim. On a screen the page draws itself, a still picture of that screen SHALL stand behind the drawer. The picture SHALL be kept in memory only, and SHALL be dropped when the drawer closes and on a lock, a sign-out and another account. The page SHALL keep its content and hold the drawer back until the app sends `frame` again, for at most 150 ms, and SHALL then show the drawer. After the drawer closes, the web view SHALL have an opaque background that fits the theme.

#### Scenario: The menu on a screen the page draws
- **WHEN** the person opens the menu on Settings
- **THEN** Settings and the tab bar stay in view behind the drawer's scrim

#### Scenario: The bar behind the drawer
- **WHEN** the person opens the menu on the native Inbox and closes it again
- **THEN** the tab bar and the add button do not change their look or place

#### Scenario: The app does not answer
- **WHEN** the drawer opens and no `frame` comes within 150 ms
- **THEN** the drawer shows over the page's own content

#### Scenario: Another account
- **WHEN** the session ends while the drawer is open and another person signs in
- **THEN** nothing of the first account's screens shows
