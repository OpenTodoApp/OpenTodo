# Design

## Context

See proposal.md for the motivation. What shapes the approach:

- "Include task titles" is the meta key `push:includeContent`. In a native shell it is **on** until turned off (`shell-reminders-on` D1). The reminders (`lib/shellPublish.ts`), the location reminders (`lib/geofences.ts`) and the Focus session (`lib/focus/shellPublish.ts`) each read it and each add their own "and the account is not encrypted".
- The apps load the web app from the user's server, so that rule ships with the server, not with the app.
- The phone's private storage already holds decrypted titles of an unlocked encrypted account: the widgets' lists. What this change adds is showing them in a notification.
- The encryption state the app keeps in memory says "not encrypted" until it is loaded at start. The stored flag is right from the first read.
- The server puts no title in a push for an encrypted account, whatever the device's subscription asks for (`internal/push` `deliverable`).
- Two unarchived changes, `push-due-date` and `ios-shell`, carry the whole requirement "Reminders scheduled on the device" with the old rule. The unarchived `location-reminders` and the Focus requirements in `focus-mode` and `native-shells` state it too.

## Goals / Non-Goals

**Goals:**

- A person with an encrypted account chooses between "Reminder / Task reminder" and the task itself, per phone.
- One place decides whether a title may be handed over, so the three publishers cannot disagree.
- Nobody's titles appear because of an update, or because of a choice made before the account was encrypted.

**Non-Goals:**

- Reading the account key outside the web view, or a title the phone does not already hold.
- Any change to what the server stores, sends or is told.

## Decisions

### D1. A choice of its own, off by default

The choice is a second per-device meta key, `shell:encryptedTitles`, off when unset. `push:includeContent` keeps its meaning for every other account. Which of the two counts follows the account's stored encryption flag, never the in-memory state, so a start cannot hand over titles before that state is loaded.

Whether the account is locked is read the same way, by `isLocked()` in `lib/e2ee.ts`: the stored flag and no stored key. The three publishers asked the in-memory state, so a phone that started locked, or refreshed in the background, was handed the reminders until that state was loaded; with the switch on, that would include their titles. The Focus publisher then needs no second listener for encryption: its live query follows the stored key, and one ordered source cannot hand over a state read before the lock after it.

Alternatives:

- **Drop the encryption check.** Smallest, but the option is on by default and the row says "Never with encryption": every encrypted account would start showing titles on its lock screen without being asked.
- **One key with another default on an encrypted account.** A stored "on", from toggling the row once or from before encryption, would count as consent to something the row ruled out.

### D2. A switch of its own, only on an encrypted account

The maintainer chose a separate switch over making "Include task titles" work for both kinds of account. It is a row of its own, "Show decrypted task titles", where that one was: an account has one titles switch, and it does what it says.

- Label: "Show decrypted task titles".
- Line: "When on, reminders name the task. The lock screen can show it." It says what changes and what becomes visible. That the server gets nothing more is in the docs: on the row it would raise a question nobody had.
- "Include task titles" loses "Never with encryption": the line reads "Off: reminders read "Reminder" until you open the app."

The settings search lists the new row only where it exists: in an app, while the account is encrypted.

Alternatives:

- **One switch for both kinds of account**, the first plan. Rejected by the maintainer: whether an encrypted title may show on a lock screen is a question of its own, and only these accounts have it.
- **Both rows on an encrypted account.** Two switches about titles, the first of which does nothing there.
- **A switch in Settings → Account → Security.** It is a choice about this phone's notifications; the other ones are here.
- **A confirmation when it is turned on.** One more thing to dismiss; the row's line says it.

### D3. One answer for every publisher

`lib/shellTitles.ts` holds both switches, moved out of `lib/shellPublish.ts` (which `lib/geofences.ts` cannot import, since it is imported by it). `shellTitlesEnabled()` already accounts for encryption, so the `encrypted` option of `shellReminders` and `shellGeofences` goes, and so does the check in the Focus publisher. This replaces the rule in `focus-live-activity` ("an encrypted account's titles never leave the web view in clear").

Two places ask for "Include task titles" itself, because they are about something else:

- The push subscription tells the server whether a push may carry titles. The server ignores it for an encrypted account, so it keeps carrying "Include task titles": the new switch makes no request, and the value is right the moment encryption is turned off.
- The `counts` view leaves the title out for an encrypted account, as today: no notification shows it.

### D4. A pushed reminder takes its title from the schedule

`UnifiedPush` gets a pure function that completes a pushed reminder from the same one in the schedule: the push's own title first, else the schedule's, and the schedule's due text as today. `PushReceiver` shows the result. Without it, a push that arrives before the phone's alarm would show "Reminder" and cancel the alarm that knows the title. With the switch off the schedule has no title, so the generic text stays. A push that arrives after the alarm changes nothing, as today: a firing already shown is not shown again.

### D5. Both apps

The screen and the rule are the web app's, shared by Android and iPhone. The iPhone app already shows a title it is handed, so showing one needs no code, and limiting the switch to Android would need an extra check. (Locking needed some: D6.)

### D6. What was shown, and what is not decrypted yet

Added in review.

- **Locking also removes the reminders already shown.** They now carry titles. Both apps already learn of the lock: the widgets' publication says `locked`. When it turns from readable to locked, Android cancels its reminder notifications and the Focus session's end, and iOS removes the delivered ones. An end that Android still owes when the lock ends the session is shown without the title. Only the change counts, so a generic reminder pushed to a locked phone stays. This needs no new bridge method and works with the web app of any server.
- **Ciphertext counts as no title.** While a device decrypts after an unlock, a row can still hold `enc:…`. `decryptedText()` in `lib/crypto.ts` answers for the three publishers, and a habit's tiny version gives way to the due. The live queries hand the title over once it is decrypted.
- **A push takes a title only from its own task.** `UnifiedPush.shown` compares the task ids, not only the reminder's.
- **The regular and location reminders have a public version on Android**, "Reminder", as urgent ones have.

### D7. The push relay on iPhone

Added in review, once `ios-push-relay` had landed.

- **The server is told "Include task titles" only.** `lib/applePush.ts` registers `includeTitles()`, as the UnifiedPush subscription does (D3). Turning "Show decrypted task titles" on or off makes no request.
- **The registration reads the stored lock too** (D1). By the in-memory state, a phone that starts locked would register again until that state is loaded.
- **A pushed reminder keeps the phone's own title.** The notification extension removes the phone's notification for the reminder it shows, so that it shows once. The server has no title for an encrypted account, so with the switch on a named reminder would turn into the generic text. Before it removes them, the extension takes the title, and the due text of the same firing, from the phone's notification of the same reminder and task: the one still waiting, else one shown for this very firing. The one still waiting decides, so a switch turned off since then counts; one already on the screen keeps the name it shows. A notification that names its task carries a mark (`titled`), so the generic text is never taken for a title. The extension gets no key and reads no task data.
- **What stays generic:** a reminder the phone has not scheduled yet, as with UnifiedPush (D4), and the push beside an urgent reminder that rings as an alarm, since iOS shows the extension no alarms. The server sends a `due` wake only for what it thinks the phone does not have, so the second is rare.

## Data model, size

One per-device meta key, cleared at sign-out with the rest of the device's data. No op field, table, route or dependency; no effect on the image or on memory. The bridge contract keeps its fields: "only when not encrypted" leaves the descriptions of `focus` and `geofences`, which changes comments in the generated types.

## Interface budget

Settings → Notifications → Push notifications keeps its number of rows: an account has one titles switch. No chrome, task property, destination, scroll region or shortcut. No layout changes, so there are no proposal stories; the row gets its stories in `nativeShell.stories.tsx`, and the decision a row in `docs/design-decisions.md`.

## Risks / Trade-offs

- [Names are visible on a locked phone, and to a watch or an app allowed to read notifications] → Off until turned on, per phone, and the row says it, on the page too (`SHOWN_LINES` in `lib/settingsCopy.ts`: it says what the choice costs). Android and iOS have their own setting to hide notification content on the lock screen. The docs name both.
- [Archiving `push-due-date` or `ios-shell` later would put the old rule back, because each carries the whole requirement] → This change updates the sentence and the scenario in both, and in `location-reminders`.
- [An Android app from before this change, with UnifiedPush on, still shows "Reminder" for a pushed reminder] → Only the pushed path; the phone's own schedule is right as soon as the server is updated. Said in the changelog.
- [A reminder set elsewhere minutes before it is due has no title on the phone] → It reads "Reminder", as today. The docs say so.
- [The Android half needs the Android SDK to build] → The decision is a pure function with a JVM unit test; `make android` or CI's Android jobs run it, and that task stays open until one of them passed.

## Migration Plan

None. The key is unset after the update, which reads as off. A server rolled back to an earlier version ignores the key and hands over no titles.
