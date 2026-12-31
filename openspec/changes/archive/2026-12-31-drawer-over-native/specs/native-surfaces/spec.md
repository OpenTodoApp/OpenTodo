## ADDED Requirements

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
