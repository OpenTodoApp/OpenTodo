## ADDED Requirements

### Requirement: Go to the start view
The shortcut registry SHALL register `g` then `Shift+V` (`go.start`, global scope, Go section) opening this device's start view, resolved as a launch resolves it and as choosing the Tasks space opens it: a built-in screen, a saved view, a project, a display, the last list used under Last used, Today under All workspaces when the start view is not one it combines, and the Inbox when the start view was deleted. The command palette SHALL offer "Go to start view" with the same keys. The registry's conflict check SHALL cover the key, and the `?` sheet and the keyboard guide SHALL list it. The start view is device state, so the key works offline and nothing is sent or converged.

#### Scenario: Back to a saved view
- **WHEN** the start view is the saved view "Soon" and the user, in a project, presses `g` then `Shift+V`
- **THEN** the saved view "Soon" opens with the Tasks space in the sidebar

#### Scenario: Built-in start view
- **WHEN** the start view is Today and the user, in Settings, presses `g` then `Shift+V`
- **THEN** Today opens

#### Scenario: From the palette
- **WHEN** the user types "start view" in the command palette
- **THEN** "Go to start view" is offered with the keys `g` `Shift+V`
