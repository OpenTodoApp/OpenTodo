## MODIFIED Requirements

### Requirement: The shell keeps the last screen for a quick start
A shell with the native frame SHALL keep an image of the last root screen and the last tab counts on the device, and SHALL draw them on an ordinary cold start until the web app reports that its page has drawn. On Android a direct launch into a task or habit SHALL start that destination without first restoring an unrelated list. For an encrypted account, the shell SHALL NOT keep or show such an image while the account is locked, and SHALL delete it on sign-out, server change and lock. The image never leaves the device and is never synced.

#### Scenario: Cold start
- **WHEN** the person opens the app after it was closed, with Native screens on
- **THEN** the tab bar and the last Today appear at once, and the live page replaces them without a jump once it has drawn

#### Scenario: Locked account
- **WHEN** the app starts with the encrypted account locked
- **THEN** no image of the last screen is shown, and the unlock screen appears

#### Scenario: Direct launch on Android
- **WHEN** someone taps a widget detail or a reminder with the app closed and the last list saved
- **THEN** Android starts opening the requested detail without first drawing the previous list

## ADDED Requirements

### Requirement: Opening a habit from an Android task link

For a visible Android phone opening a task link, once local account and unlock checks permit access, the web app SHALL prepare the appropriate detail screen from the local task. A habit series shown as a habit SHALL open without waiting for the ordinary task editor. The existing route, permissions and feature settings still decide which page is shown. This SHALL work offline with cached code, make no data writes and leave convergence unchanged.

#### Scenario: A task link names a habit series
- **WHEN** a widget or reminder opens a task link to a cached habit series with Habits on
- **THEN** the phone prepares the habit page while opening the local copy, without loading the task editor first

#### Scenario: A regular task or an occurrence
- **WHEN** a task link opens a regular task or one occurrence record
- **THEN** the phone prepares the task editor and does not wait for a habit page

#### Scenario: The account is locked
- **WHEN** the local account is locked, restricted or owned by another user
- **THEN** preparing the phone screen does not read the linked task or reveal its contents
