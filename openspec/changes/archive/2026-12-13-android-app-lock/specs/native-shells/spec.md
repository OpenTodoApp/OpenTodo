## ADDED Requirements

### Requirement: App lock on Android
The Android shell SHALL offer an app lock, a setting of the phone that is off by default, stored only in the app's private storage, and never synced. The shell SHALL list the bridge capability `app-lock` only in the visible app on a phone that has a PIN, pattern or password. The web app SHALL then show an **App lock** switch in Settings → Account → Security. Turning it on SHALL first ask the system prompt and SHALL leave it off when the prompt fails or is cancelled. With the lock on, the shell SHALL cover the app's screen and show the system prompt (a fingerprint or face, or the phone's PIN, pattern or password) when the app process starts and when the app returns after one minute or more away, before any of the page is drawn. A cancelled prompt SHALL leave the cover with one button that asks again, and Back SHALL leave the app. If the phone no longer has a screen lock, the shell SHALL not lock. On Android 13 and later the shell SHALL keep the app's picture out of recent apps while the lock is on. Reminders, notifications and their actions, widgets and background runs SHALL work as before, and the lock SHALL encrypt nothing.

#### Scenario: Turned on
- **WHEN** the user turns on App lock and confirms with a fingerprint
- **THEN** the next time the app opens, it shows the fingerprint prompt before any task, and the PIN works as well

#### Scenario: A glance away
- **WHEN** the lock is on and the user switches to another app for twenty seconds and back
- **THEN** the app shows as it was, without a prompt

#### Scenario: Prompt cancelled
- **WHEN** the prompt is cancelled
- **THEN** the cover stays with **Unlock OpenTodo**, and nothing of the page shows until a prompt succeeds

#### Scenario: No screen lock
- **WHEN** the phone has no PIN, pattern or password
- **THEN** Settings shows no App lock switch, and a lock turned on before the screen lock was removed no longer locks

#### Scenario: Reminders while locked
- **WHEN** the lock is on and a reminder fires
- **THEN** the notification and its Done work as before, and opening the task asks for the fingerprint first
