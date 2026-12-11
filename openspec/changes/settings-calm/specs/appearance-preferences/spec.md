# Spec Delta

## ADDED Requirements

### Requirement: Progressive disclosure in Theme and density settings
Settings › Appearance › Theme and density SHALL display one theme list at a time (a Light / Dark switch when Mode is `system`), render accents as a compact swatch row with a Custom button, and open custom theme management in a "Customize themes" dialog. All changes SHALL stay offline-editable and converge via the existing operation log.

#### Scenario: System mode switches between Light and Dark theme lists
- **WHEN** Mode is set to `system` on Theme and density
- **THEN** only one side's theme list is shown at a time with a Light / Dark switch to pick the other side's theme

#### Scenario: Custom theme management opens in a dialog
- **WHEN** a user clicks "Customize themes" on Theme and density
- **THEN** a modal dialog opens with the user's custom themes, New theme, Import, and Download template actions, and returns focus to the trigger when closed
