## ADDED Requirements

### Requirement: Keep dates in the title
Settings → Capture → Quick add SHALL offer "Keep dates in the title", off by default, stored on the device with the other quick-add settings and never synced, shown while parsing is on. With it on, a line read with quick-add syntax on that device (quick add, the native quick add, Search's Add as a task, Make tasks, the Android notification's reply, a typed subtask) SHALL keep the words of its recognised due date in the title, as typed, and SHALL still set the due date; every other recognised attribute SHALL leave the title as before (GitHub issue #3432). It changes only how the line is read, so it needs no connection and nothing to converge.

#### Scenario: Date kept
- **WHEN** the setting is on and the user adds "22 December Fix the car p1"
- **THEN** the task "22 December Fix the car" is due on 22 December with priority 1

#### Scenario: Off by default
- **WHEN** the setting was never changed and the user adds "22 December Fix the car"
- **THEN** the task "Fix the car" is due on 22 December
