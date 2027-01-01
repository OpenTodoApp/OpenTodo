## ADDED Requirements

### Requirement: Workspace selection on the phone and tablet

In an individual workspace the usual phone navigation rules SHALL apply. In All workspaces the bar, tablet rail and native frame SHALL show only the combined destinations in sidebar order, including Calendar when available. Leaving the combined list SHALL restore the ordinary places without overwriting the saved choice. The native sidebar SHALL offer the same destinations and keep the workspace switcher.

The Today dot and its long press SHALL use the same live list on a workspace switch, even before writes settle. A remembered Projects target SHALL belong to the selected workspace. The same rules SHALL apply offline and after sync without writing new data.

#### Scenario: An empty Today after a workspace switch
- **WHEN** a person on Upcoming leaves a workspace with a task due today for one with nothing left today
- **THEN** as soon as the second workspace's tasks appear, the Today icon has no dot or spoken count from the first workspace

#### Scenario: All workspaces on the phone
- **WHEN** the person has chosen their own four tabs and switches to All workspaces while offline
- **THEN** the phone offers the combined destinations in sidebar order, a tap on one stays in All workspaces and the Today count includes only the workspaces shown

#### Scenario: Calendar unavailable and then leaving All workspaces
- **WHEN** none of the workspaces shown has Calendar on
- **THEN** only Today and Upcoming appear in the combined bar and switching to a single workspace restores its usual places

#### Scenario: The Projects tab after leaving All workspaces
- **WHEN** someone last opened a Family project and now taps Projects in Personal
- **THEN** the Projects list in Personal appears and the workspace stays Personal

#### Scenario: An earlier timed task is not in the combined count
- **WHEN** a person holds Today in All workspaces and an earlier task belongs to a hidden workspace, an archived project or someone else
- **THEN** the phone and native frame pick the next timed task from the same open count, or open Today if none remains

#### Scenario: An anchored calendar page
- **WHEN** the person in All workspaces opens the week of a specific date
- **THEN** Calendar is selected on the tablet sidebar as on the phone
