## ADDED Requirements

### Requirement: Reminders from the native task page
With Native screens on, on an iPhone, Reminder on the native task page SHALL open a native menu with the task panel's reminder presets (before the due time and, with a deadline, before the deadline) and Custom…, which opens the web task page. A preset the task already has SHALL be checked. A read-only or done task shows its count without the menu.

#### Scenario: An hour before
- **WHEN** the person opens Reminder and picks 1 hour before
- **THEN** the task has a reminder an hour before its due time, and the menu shows it checked

### Requirement: A checked reminder preset removes it
Picking a checked preset in the task page's Reminder menu SHALL delete that reminder, as Delete reminder in the task panel does. Every word SHALL come from the web app.

#### Scenario: Remove
- **WHEN** the person picks the checked 1 hour before
- **THEN** that reminder is gone and the row's count goes down
