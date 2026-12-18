# Spec Delta

## ADDED Requirements

### Requirement: Reminder sound
Settings → Notifications → Reminders SHALL offer **Reminder sound**, an account-level switch that is on unless the user turned it off. It SHALL be a synced user preference (`user_prefs.reminder_sound`, `"off"` when off; an empty or unknown value reads as on and is kept), written as a field-level operation applied locally first, so it can be changed offline and converges by per-field last-writer-wins like every preference. While it is off, reminder notifications SHALL make no sound: the browser and the installed web app SHALL show them silent, the Android app SHALL post them on a notification channel without a sound, and the iPhone app SHALL schedule them without a sound. An urgent reminder SHALL keep its sound. The web app SHALL mark each reminder it hands to a native app as silent, so the native app reads the flag and decides nothing itself. Pushes the iPhone push relay sends, and location reminders, are not covered.

#### Scenario: Turned off on one device
- **WHEN** the user turns Reminder sound off on the computer while the phone is offline, and the phone syncs later
- **THEN** the phone's Settings shows it off, and the phone's next reminders are shown without a sound

#### Scenario: A silent reminder in the browser
- **WHEN** Reminder sound is off and a reminder push arrives with the app closed
- **THEN** the notification is shown silent

#### Scenario: Android's quiet channel
- **WHEN** Reminder sound is off and a reminder fires in the Android app
- **THEN** it is posted on the Quiet reminders channel, which has no sound, and with the switch on again the next one is posted on Reminders

#### Scenario: An urgent reminder
- **WHEN** Reminder sound is off and an urgent reminder fires
- **THEN** it rings as it would with the switch on

#### Scenario: Two devices disagree
- **WHEN** device A turns Reminder sound off and device B, both offline, turns it on later, and both sync
- **THEN** every device shows it on
