## MODIFIED Requirements

### Requirement: Snooze and dismiss
Snoozing a reminder SHALL set a new firing time (10 minutes, 1 hour, tomorrow at 09:00 local, or, from the in-app notification, a date and time the user picks with **Until…**) and clear its delivered time; dismissing SHALL set the dismissed time. Both SHALL be available from the in-app notification, from the system notification's actions and from the task's detail panel, and SHALL be recorded as ordinary operations, queued when offline and converging by last-writer-wins. **Until…** SHALL open the date and time fields of an "At a time" reminder on the card, starting at the next full hour; Escape in them SHALL close them only.

#### Scenario: Snooze from a system notification while offline
- **WHEN** the user taps "Snooze 10 min" on a system notification with no network
- **THEN** the reminder is rescheduled locally, fires again in 10 minutes on that device, and the change is uploaded on reconnect

#### Scenario: Dismissed on one device, snoozed on another
- **WHEN** the same fired reminder is dismissed on device A and later snoozed on device B before either syncs
- **THEN** after sync every device shows the reminder snoozed, because the later edit wins per field, and it fires once more at the snoozed time

#### Scenario: Snooze until a chosen time
- **WHEN** the user presses **Until…** on an in-app notification at 16:27, keeps the proposed 17:00 or picks Friday 14:30, and presses Snooze
- **THEN** the reminder fires again at that moment on every device, and the task's due date and deadline are unchanged

#### Scenario: A moment already past
- **WHEN** the picked date and time is before now
- **THEN** nothing is written and the fields say "Pick a time after now."

### Requirement: Compact in-app reminder on touch
On a device whose pointer is coarse, and in a window narrower than 640 px, the in-app notification of "In-app delivery" SHALL be one compact card: the task's name on one line, which opens the task; the reminder's time on one line; and one row with two actions, "Snooze" and "Dismiss", each at least 44 px high and wide on touch. "Snooze" SHALL open the snooze choices of "Snooze and dismiss" (10 minutes, 1 hour, tomorrow at 09:00, Until…) as a menu, a bottom sheet below 640 px, reachable by tap and by keyboard (Enter opens it, the arrow keys move, Enter chooses); Escape in the menu SHALL close the menu only, and Escape on the card SHALL dismiss the reminder. When several reminders are due, the card SHALL show the one that fired first and the number of the others, and the next SHALL take its place when the first is answered. The card SHALL be announced as before (an alert named "Reminder" and the task's name) and SHALL sit in the toast stack of `app-shell` "Notices are toasts", clear of the tab bar and the floating add button like every toast. After an answer, focus that was in the card SHALL move to the next card, or, when none is left, back to the element that had it before the reminder took it. With a fine pointer on a window of 640 px or more the card SHALL keep its snooze buttons (the three presets and Until…) and Dismiss, one card per due reminder up to four. This is presentation only: the answers are the reminder operations of "Snooze and dismiss", written locally, queued offline and converging by last-writer-wins.

#### Scenario: A due reminder on a phone
- **WHEN** a reminder for "Renew passport" is due and the app is open on a 360 px touch screen
- **THEN** one card shows "Renew passport", the reminder's time, and "Snooze" and "Dismiss" on one row, each 44 px high

#### Scenario: Snooze from the sheet
- **WHEN** the user taps Snooze on the card on a phone and then "1 hour"
- **THEN** the sheet closes, the reminder's firing time is one hour from now as one reminder operation, and the card leaves

#### Scenario: Snooze by keyboard on a tablet
- **WHEN** focus is on the card's Snooze button at 768 px and the user presses Enter, Arrow Down, Enter
- **THEN** the menu opens with focus on "Snooze 10 min", and the reminder is snoozed by one hour

#### Scenario: Escape in the menu
- **WHEN** the snooze menu is open and the user presses Escape
- **THEN** the menu closes, focus is on Snooze, and the reminder is neither snoozed nor dismissed

#### Scenario: Several due reminders
- **WHEN** four reminders are due on a phone
- **THEN** one card shows the one that fired first with "+3 more reminders", and after it is dismissed the next one shows with "+2 more reminders" and focus on its Snooze button

#### Scenario: Offline
- **WHEN** the device is offline and the user snoozes a reminder from the compact card
- **THEN** the reminder fires again on this device at the new time, and the change uploads on reconnect

#### Scenario: A mouse on a wide window
- **WHEN** two reminders are due at 1280 px with a mouse
- **THEN** two cards show, each with "Snooze 10 min", "1 hour", "Tomorrow 09:00" and "Dismiss"
