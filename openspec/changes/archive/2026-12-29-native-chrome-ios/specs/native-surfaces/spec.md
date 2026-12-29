## ADDED Requirements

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
