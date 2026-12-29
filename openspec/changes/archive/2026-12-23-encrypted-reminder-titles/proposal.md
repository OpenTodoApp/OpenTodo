# Proposal

## Why

On an account with end-to-end encryption, every reminder in the phone apps reads "Reminder / Task reminder", so a person has to open the app to learn what it is about. Some people want exactly that. Others would rather see the task on their own phone, and have no way to ask for it: **Include task titles** shows as on there and does nothing. The same phone already shows the decrypted titles in its home-screen widgets, and a browser on the same account already names the task in its push notifications, from its own copy.

## What Changes

- **A switch of its own for an encrypted account, "Show decrypted task titles"**, in Settings → Notifications → Push notifications of the Android and iPhone apps. It is per phone and **off until the person turns it on**. On, a reminder shows the task's title and when it is due, exactly as on an account without encryption. Off, it reads "Reminder / Task reminder", as today.
- **Only an encrypted account has it.** It takes the place of **Include task titles** there, which never did anything for an encrypted account. Every other account keeps **Include task titles** and never sees the new switch, on the page or in the settings search.
- **No earlier answer counts.** Include task titles is on by default, so the two are stored apart. After the update nothing new shows on anyone's lock screen, and turning encryption on later hides the titles until the person asks for them.
- **Everything the app shows follows it**: reminders, urgent alarms, location reminders and the Focus notification.
- **UnifiedPush (Android).** The server cannot read the title, so a pushed reminder arrives without one. The app then takes it from the same reminder in the phone's own schedule, as it already does for the due text.
- "Never with encryption" leaves the line under Include task titles, since an encrypted account now has a choice.

Nothing changes for the server: it receives no title, is not told about the switch, and a push carries no title for an encrypted account. Locking the account or signing out still deletes the phone's schedule with its titles. No op field, no route, no environment variable.

Out of scope:

- **Browsers and the installed web app**, which already name the task from the device's copy.
- **Delivery channels** (ntfy, Pushover, Gotify, webhooks), **email and calendar feeds**: the server writes those and cannot read the title.
- **A pushed reminder the phone has not scheduled yet**, one set on another device minutes before it is due: it still reads "Reminder".
- **The iPhone push relay** (`ios-push-relay`), which is not built yet.
- **The next task's title in the bridge's `counts` view**: no notification shows it, so it stays out for an encrypted account.

ROADMAP.md: none. It builds on the shipped `shell-reminders-on` and `e2ee`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: what a shell is handed for a notification on an encrypted account, and where a pushed reminder without a title takes it from.
- `focus-mode`: the session handed to a shell carries the title on an encrypted account while that switch is on.
- `reminders`: the notification settings of an encrypted account have their own titles switch, off by default.

## Impact

- **Web app**: both titles switches in one module (`web/src/lib/shellTitles.ts`), read by `lib/shellPublish.ts`, `lib/geofences.ts`, `lib/focus/shellPublish.ts`, `lib/shellPush.ts` and `app/ShellChannelHost.tsx`; the row in `app/ShellNotifications.tsx`; its entry in the settings search (`app/settingsIndex.ts`); its copy and the translations.
- **Android app**: `UnifiedPush.kt` and `PushReceiver.kt`. An installed app has the switch as soon as the server is updated, because it loads the web app from there; only a reminder pushed through UnifiedPush needs the new app.
- **iPhone app**: no code. It shows a title it is handed.
- **Bridge contract**: no field changes, only the wording of two descriptions.
- **Docs**: `push-notifications.md`, `android-app.md`, `ios-app.md`, `reminders.md`, `e2ee.md`, `design-decisions.md`.
- No dependency.
