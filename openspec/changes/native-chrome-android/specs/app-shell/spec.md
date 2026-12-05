## ADDED Requirements

### Requirement: Hosted in a native frame
When the web app runs inside an app whose native frame draws the tab bar and Back, the web app SHALL leave out its own tab bar, its add button, its page transitions and its edge swipe, SHALL keep the room the native bar takes under the last row of every list, and SHALL keep every page header, sheet, dialog, menu, row gesture and the menu drawer as specified elsewhere. In a browser, in the installed web app and in an app without the frame, nothing changes. This is presentation only; every action stays the same local operation offline.

#### Scenario: Hosted Today
- **WHEN** the web app runs hosted in the Android app's frame
- **THEN** Today shows its header and its rows, and neither the web tab bar nor the web add button

#### Scenario: In a browser
- **WHEN** the same web app runs in a phone's browser
- **THEN** the web tab bar, the add button, the page transitions and the edge swipe work as before
