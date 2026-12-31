# Notes for App Review and Beta App Review

Paste into App Store Connect → the version's **App Review Information** → Notes, and into **TestFlight → Test Information** → Beta App Review notes before inviting external testers. Tick "Sign-in required" and enter the review account (`appreview@open-todo.app`; the owner keeps the password and enters it there, never in this repository).

---

OpenTodo is a client for OpenTodo, an open-source task manager that people run on their own server. The app asks for the server's address on its first screen.

For this review we run a server at review.open-todo.app with a reviewer account that has sample content and a project ("Household") shared by a second user, so every feature is available:
1. On the first screen, enter review.open-todo.app and tap Connect.
2. Sign in with the user name and password in the review information.

Features to try: add a task (quick add understands "tomorrow 3pm"), reminders (allow notifications when asked), the share sheet (share a link from Safari to OpenTodo), the Today and Completed widgets, "Use my location" in a task's location (allow location while using the app when asked), the shared project "Household" with its assignments, and Settings. Face ID unlock applies only to accounts with end-to-end encryption, which can be turned on in Settings → Encryption.

Reminders on time with the app closed (new in 1.34): on review.open-todo.app the server's owner has turned on push through OpenTodo's relay. To try it:
1. In the app, open Settings → Notifications and turn on "Deliver on time" (allow notifications when asked).
2. Close the app completely (swipe it away).
3. On a computer, open review.open-todo.app in a browser, sign in with the same account and add a task with a reminder two minutes from now.
4. The reminder arrives on the iPhone on time, with its title, while the app stays closed.

How it works: the user's own server asks the project's relay (push.open-todo.app) to wake the phone through Apple Push Notification service. The relay receives only Apple's device token and a sealed code, never a task, a title, a name or an account, and stores nothing. On waking, the app's notification service extension asks the user's own server what is due and shows it. Push is off until the server's owner allows it and the person turns it on. Details: https://open-todo.app/docs/push-relay/ and https://open-todo.app/privacy/#push-relay

The public demo (demo.open-todo.app, "Try the demo") also works without an account, but it turns off sharing and settings.

Accounts are created on each person's own server, by the person who runs it. The app creates no accounts and offers no sign-up, so there is no account to delete in the app. Signing in uses the server's own accounts or the identity provider its owner set up.

What the app adds to the web page:
- Reminders scheduled on the phone as local notifications, with Snooze and Dismiss, and, when the person turns on "Deliver on time", remote notifications through Apple so a reminder set on another device arrives while the app is closed
- A share extension: links, text, photos and files from other apps become a new task
- A Today widget, and a Completed widget with today's count and a bar per day for the last seven days
- Location while the app is in use, only for the server's own pages: "Use my location" fills a task's location; requests from any other page (a sign-in provider's, for one) are refused without asking
- Face ID or Touch ID unlock of an end-to-end encrypted account (the key stays in the Keychain)
- Microphone (voice notes) and camera (photos for a task) only when the person uses them

The app collects no data. It contacts only the server the person enters, and Apple's push service when the person turns on "Deliver on time".
