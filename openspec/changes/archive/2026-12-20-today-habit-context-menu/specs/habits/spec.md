## ADDED Requirements

### Requirement: Today habit card context menu

A habit card in Today SHALL open the same actions menu as its Habits board row on right-click anywhere on the card or when the focused card control invokes the keyboard context menu. A pointer-opened menu SHALL be placed at the pointer. Actions SHALL use the same availability rules, Undo, offline writes and convergence as the Habits board. Opening the menu SHALL neither check in nor navigate away. The menu SHALL load on demand. The check-in ring SHALL accept the menu’s Space and Shift+Space shortcuts where offered.

#### Scenario: Right-click a due habit
- **WHEN** a person right-clicks a due habit card in Today
- **THEN** the menu offers Check in, Log the tiny version, Skip this day, Open and Edit, where each action is available on the Habits board

#### Scenario: Target and amount habits
- **WHEN** a person opens a target or amount habit card's menu
- **THEN** its actions match the board, including no Skip for a target and the amount controls for an amount habit

#### Scenario: Keyboard context menu
- **WHEN** a person invokes the context menu from a focused card control
- **THEN** the menu opens and can be operated and dismissed with the keyboard
