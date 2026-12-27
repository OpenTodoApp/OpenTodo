## ADDED Requirements

### Requirement: Planning list width
From 1024 px the planning list's left edge SHALL be a resize handle that works as the docked task's ("Panel width and expansion" in `app-shell`): dragging changes the width, ← and → change it by 16 px (64 px with Shift), and Home or a double click restore the default. The handle SHALL be a focusable separator named "Resize the planning list". The width SHALL be kept on the device apart from the task panel's width and SHALL never be synced. It SHALL stay between 22 rem and the window's width less 38 rem (at most 64 rem). Below 1024 px the list keeps its sheet and has no handle.

#### Scenario: Widen the planning list
- **WHEN** the user drags the planning list's left edge 100 px to the left on a 1600 px wide screen, then reloads the Calendar
- **THEN** the list is 100 px wider, and after the reload it keeps that width while a docked task keeps its own

#### Scenario: No handle on a narrow window
- **WHEN** the user opens the planning list on a 900 px wide window
- **THEN** the list opens as a sheet without a resize handle
