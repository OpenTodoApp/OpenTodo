## MODIFIED Requirements

### Requirement: Assigned to me sidebar entry
Assigned to me SHALL be a built-in view on the Views page (`custom-views` "Built-in views"), listed there only when the user is a member of at least one shared project, and pinnable to the sidebar's Favourites group; it SHALL NOT be a sidebar or More destination of its own. The view SHALL stay reachable by its address `/assigned`, the command palette and its shortcut, and SHALL list the same tasks as before.

#### Scenario: Solo install
- **WHEN** a user has no shared project and no assigned task
- **THEN** neither the sidebar nor the Views page shows Assigned to me, and `g a` still opens the view with its empty state

#### Scenario: Pinned from the Views page
- **WHEN** a member of a shared project chooses Pin on Assigned to me on the Views page
- **THEN** Assigned to me appears in the Favourites group on every device of that user after sync, and opens `/assigned`
