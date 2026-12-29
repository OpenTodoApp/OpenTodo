## ADDED Requirements

### Requirement: Display options on Anytime, Someday and Assigned to me
Anytime, Someday and Assigned to me SHALL offer the Display options panel of saved views (OpenSpec `custom-views` "Display panel") from a display button among the header's actions, and below 768 px in the phone bar's slot that project and label pages use, or as the Display options item of the phone menu. The panel SHALL offer only **Nest subtasks** (off by default) and, while Nest subtasks is on, **Reset**. It SHALL NOT offer Layout, Rows, Group by, Order by, More options, Completed tasks, Later days, Include sub-projects or Show on rows. A choice SHALL apply at once. Reset SHALL put Nest subtasks back to off and move focus to the panel's first control. The view's grouping by project and its fixed order SHALL stay unchanged by any option.

#### Scenario: Anytime's choices
- **WHEN** the user opens Display options on Anytime
- **THEN** the panel shows Nest subtasks off, no Group by, Order by, Rows, Show on rows or More options, and no Reset

#### Scenario: Toggle and Reset
- **WHEN** the user turns Nest subtasks on for Someday, then chooses Reset
- **THEN** the rows are flat again, the stored choice is empty, Reset disappears and focus is on the Nest subtasks switch

#### Scenario: Fixed grouping and order
- **WHEN** Nest subtasks is on in Assigned to me
- **THEN** tasks stay grouped by project in their due-date and priority order, with no Group by or Order by control

#### Scenario: Phone
- **WHEN** the user opens Anytime on a 375 px screen
- **THEN** Display options is in the bar's slot and its menu item opens the panel as a bottom sheet

### Requirement: Nest subtasks in Anytime, Someday and Assigned to me
With Nest subtasks on, Anytime, Someday and Assigned to me SHALL list a subtask under its parent when both are listed in the same project group, indented one level per depth, with the collapse toggle, the per-device collapsed state and the Left and Right keys of a project's tree, and announced with its level as in a project. The view's order SHALL apply to the group's top-level rows, and subtasks SHALL keep their manual order under their parent. A subtask whose parent is not listed in that group SHALL stay a row of its own with the breadcrumb naming its parent, and the parent SHALL not be added to the view. With nesting off, the views SHALL list subtasks flat as before, each naming its parent. The option SHALL change only how the rows are laid out and SHALL leave each view's task count, sidebar count, icon badge and membership unchanged.

#### Scenario: Parent and child in one project group
- **WHEN** Nest subtasks is on in Anytime and "Plan trip" and its subtask "Book flights" are both listed in "Home"
- **THEN** Anytime lists "Plan trip", then "Book flights" indented one level, and its group count is unchanged

#### Scenario: Parent not listed
- **WHEN** Nest subtasks is on in Someday and only the parked subtask "Book flights" is listed, while its parent "Plan trip" is not parked
- **THEN** Someday lists "Book flights" once as its own row with the breadcrumb "Plan trip" and does not list "Plan trip"

#### Scenario: View order and child order
- **WHEN** Nest subtasks is on in Assigned to me and two parents are listed by due date then priority, each with subtasks in manual order
- **THEN** the top-level rows follow the view's order and each parent lists its subtasks in their manual order

#### Scenario: Collapse on this device
- **WHEN** the user selects a parent with subtasks in Assigned to me with Nest subtasks on and presses Left
- **THEN** its subtasks are hidden on this device and the parent row says it is folded

#### Scenario: Off by default
- **WHEN** the user has never turned Nest subtasks on and opens Anytime, Someday or Assigned to me
- **THEN** every task is a flat row and a subtask with a listed parent is a separate row naming it

### Requirement: Options of Anytime, Someday and Assigned to me are stored per view and synced
Each view's Nest subtasks choice SHALL be stored in the user's personal preferences, separately for Anytime, Someday and Assigned to me, in the additive `user_prefs` fields `anytime_subtasks`, `someday_subtasks` and `assigned_subtasks` (`"nested"` or empty), as one operation per changed field written locally first. They SHALL work offline, follow the user to their own devices after sync, survive a restart and never reach other members of a shared project. Concurrent changes SHALL converge per field (last writer wins), so changing two views on two devices preserves both. A missing, empty, unknown or out-of-place stored value SHALL read as off and SHALL not be rewritten. A client that does not know these options SHALL show the views flat as before and keep the stored values. The values are settings, not content: they SHALL not be encrypted and SHALL be included in the export and restored by its import.

#### Scenario: Offline and synced
- **WHEN** the user turns on Nest subtasks on Anytime on the laptop while offline, then reconnects and opens Anytime on the phone
- **THEN** the laptop nests subtasks at once and the phone shows them nested after sync

#### Scenario: Two devices, two views
- **WHEN** the laptop turns on Nest subtasks on Anytime offline while the phone turns it on for Assigned to me offline, and both sync
- **THEN** every device nests subtasks on both views

#### Scenario: Value from a newer client
- **WHEN** a newer client stores an unknown value in `someday_subtasks`
- **THEN** this version shows Someday flat and leaves the stored value unchanged

#### Scenario: Not a project member's business
- **WHEN** Ana turns on Nest subtasks on Assigned to me and Ben shares a project with her
- **THEN** Ben's Assigned to me is unchanged
