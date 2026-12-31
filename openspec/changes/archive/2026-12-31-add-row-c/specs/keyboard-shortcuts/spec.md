## ADDED Requirements

### Requirement: q opens the quick add panel where there is no list
On a computer (a window at least 48 rem wide), `q` outside a text field on a page that has no list of its own SHALL open the quick add panel (`web-app` "Quick add panel"), and the calendar's `q` SHALL open it with the focused day; on a list page `q` SHALL keep focusing the list's row. In Settings, and in a narrower window, `q` SHALL open the command bar in Add mode as before. The key SHALL stay registered once, with no new conflict.

#### Scenario: On the calendar
- **WHEN** the person is on the calendar's day view for Friday and presses `q`
- **THEN** the panel opens with focus in its row, and a task added there is due Friday

#### Scenario: In Settings
- **WHEN** the person presses `q` in Settings
- **THEN** the command bar opens in Add mode, as before
