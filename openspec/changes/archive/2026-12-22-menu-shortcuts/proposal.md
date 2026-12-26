# Proposal

## Why

Menus show keyboard shortcuts but only implement focus navigation and type-ahead. Pressing a displayed key, such as Shift+Space for a habit's tiny check-in or F2 for Rename, should invoke the item in the open menu.

## What Changes

- Activate advertised shortcuts on enabled items in every shared action menu, including chords, alternatives and sequences.
- Keep ordinary menu navigation, focused-item activation, the device's single-key preference, input method composition and the current overlay's scope.
- Use the same selection, confirmations, focus restoration, permissions and Undo as choosing the item with a pointer.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `design-system`: menu keyboard navigation includes advertised shortcuts and their precedence.

## Impact

Advances the `menu-shortcuts` roadmap row. Web/PWA menus and their keyboard guide change. Task data, sync, routes, native-only menus, keyboard settings and shortcut assignments are out of scope. No new dependency, mandatory environment variable or op-log change.
