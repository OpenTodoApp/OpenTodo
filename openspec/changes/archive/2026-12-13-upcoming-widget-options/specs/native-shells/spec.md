# Spec Delta

## ADDED Requirements

### Requirement: The Upcoming widget follows Upcoming's options
The Android Upcoming widget SHALL list what the app's Upcoming lists under the options the person chose for it in the app, computed by the web app and published with the widget's data, never decided by the shell:

- With **Start with Today** on, Today's tasks SHALL lead under a "Today" heading, overdue tasks first and blocked tasks last, in Today's chosen order, and SHALL be counted; with it off the widget SHALL start with Tomorrow.
- Each day from Tomorrow on SHALL be in the order chosen in Upcoming's Display options; Manual order SHALL be the day order Today and Upcoming share.
- Tasks assigned to someone else SHALL be listed when the account lists them in the personal lists, and left out otherwise.
- With **Show repeating occurrences** on, on that phone, the next dates of repeating tasks within 14 days SHALL follow each day's tasks, outside the count and without a completion circle; a tap on one SHALL open the repeating task.

The account's options are synced preferences, so the widget SHALL follow a change made on any device, once the phone has synced, and SHALL keep the last published list while offline. Show repeating occurrences is kept on the phone and SHALL apply to that phone's widget only. A change SHALL reach the widget with the next publication, without reopening the widget.

A shell that does not know projected dates SHALL complete nothing when one of them is ticked.

#### Scenario: Start with Today
- **WHEN** the person has turned on Start with Today in Upcoming, and has one task due today, one overdue and one due tomorrow
- **THEN** the Upcoming widget lists the overdue task and today's task under "Today", then tomorrow's task under "Tomorrow", and its count is three

#### Scenario: Show repeating occurrences
- **WHEN** Show repeating occurrences is on in Upcoming on this phone and "Water the plants" repeats every two days from tomorrow
- **THEN** the widget lists it under tomorrow with a completion circle, and under the following dates within 14 days without one, and the count includes it once

#### Scenario: A projected date is read-only
- **WHEN** the person taps a projected date of "Water the plants" in the widget
- **THEN** the app opens "Water the plants", and nothing is completed

#### Scenario: Display options order
- **WHEN** the person orders Upcoming by title in Display options on the laptop
- **THEN** after the phone syncs, each day in the widget lists its tasks by title

#### Scenario: Tasks of others
- **WHEN** the account lists tasks assigned to others in the personal lists and Ana's task is due tomorrow
- **THEN** the widget lists Ana's task under Tomorrow

#### Scenario: An older app
- **WHEN** an Android app that does not know projected dates draws the publication and the person ticks a projected date
- **THEN** no task is completed, and the row shows again once the tick expires
