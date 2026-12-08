# Spec Delta

## MODIFIED Requirements

### Requirement: Time sectors switch
Each user SHALL have the preference `time_sectors`, an additive user_prefs field. Empty or any unknown value means off, `on` means on, and a client SHALL keep an unknown value unchanged. It SHALL be written as an operation, synced to that user's devices only, editable offline, and converging by last-writer-wins. Settings → General → Features SHALL show it as a switch, off by default whichever How you work choice is made. While it is off:
- the Sector segment is hidden unless the task has a sector;
- the planning list has no Time sectors source;
- quick add recognises no sector phrase;
- the weekly review shows no sector section.

Chips, filters, placement and every API SHALL keep working.

#### Scenario: Simple lists see nothing new
- **WHEN** a user with Simple lists who never turned the switch on opens a task's When popover, the planning list and quick add
- **THEN** none of them shows anything about sectors

#### Scenario: A sector from elsewhere with the switch off
- **WHEN** the switch is off and a task gets the sector `2026-W45` from the CLI
- **THEN** the task shows a "Next week" chip and the When popover shows the Sector segment for that task with Clear

#### Scenario: Turned on on another device
- **WHEN** the user turns the switch on on the laptop while the phone is offline, and the phone syncs
- **THEN** the phone shows the Sector segment without a reload
