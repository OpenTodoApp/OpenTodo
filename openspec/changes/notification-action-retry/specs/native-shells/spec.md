## MODIFIED Requirements

### Requirement: A background run ends when the app is done
A shell that runs the web app in the background MAY offer the bridge capability `background` to that run. The web app, in a run that lists it, SHALL tell the shell it is done once it has synced, or found it cannot (offline, signed out, a locked encrypted account), and has handed over the reminders and the widget data that follow from it. The shell SHALL end the run then, and SHALL end it by itself after a limit of at least 60 seconds on Android and within the time iOS grants when nothing is heard. A run that performs a notification action SHALL be done only after the action's operation is stored on the device, and SHALL count the action as stored only when it was: when writing it fails, when Done finds neither the reminder nor its task on the device, or when the action has not been stored by the time the web app says it is done, the web app SHALL tell the shell then that the action did not apply, and an action still waiting SHALL then write nothing. Done on a task already completed, deleted or moved on elsewhere has nothing left to do and counts as stored. The Android shell SHALL run a notification action again, at most five runs in all and over at least a quarter of an hour, when the web app says it did not apply, or when the run's page did not load (no network, the server down or answering an error); a page that loaded and said nothing (an older web app) SHALL end the run as before, without a repeat. After the last run the action is given up: a reminder or task that is gone stays as it is, and a due reminder still shows in the app. The notification SHALL still go at the tap. A notification action SHALL name the firing it answers (for a location reminder, the crossing), and Done on a repeating task SHALL write nothing when one of the series' occurrences was completed at or after that firing, on this device or another: a Done applied once is not applied again by a repeat, for time, absolute, deadline and location reminders alike. Offline, a run stores the action on the device as before and it goes out with the next sync. A run SHALL change nothing but through the web app's own operations, so an interrupted run loses nothing: what it did not send goes out with the next sync.

#### Scenario: A quick refresh
- **WHEN** a background run syncs and hands over the schedule in four seconds
- **THEN** the run ends then, not after its limit

#### Scenario: A slow server
- **WHEN** the sync of a background run takes 40 seconds on Android
- **THEN** the run lasts until the schedule is handed over, and a reminder set on another device is scheduled

#### Scenario: Offline
- **WHEN** a background run starts without a connection
- **THEN** the web app hands over what the device already knows, says it is done, and the run ends

#### Scenario: An older web app
- **WHEN** the server's web app does not know the capability
- **THEN** the run ends at its limit, as before

#### Scenario: A Done that did not apply is run again
- **WHEN** the user taps Done on a repeating task's notification while the phone cannot load the app (the server does not answer and nothing is cached)
- **THEN** the notification goes, the Android app runs the action again later, and once a run stores it the occurrence is completed and the series moves on, on every device after sync

#### Scenario: The reminder is not on the device
- **WHEN** a background run opened for Done finds neither the reminder nor its task on the device
- **THEN** it writes nothing, says the action did not apply and ends at once, and the Android app runs it again, five runs at most; after the last run the action is given up

#### Scenario: A Done applied once is not applied again by a repeat
- **WHEN** Done on an absolute reminder of a daily task was stored, but the Android app runs it again (the first run was cut off before it reported, or the task was completed on another device after the firing)
- **THEN** the repeat writes nothing: the occurrence of that firing is completed once and the task moves on by one day only
