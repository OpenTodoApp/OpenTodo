## ADDED Requirements

### Requirement: Finnish iOS localization

The iOS app, widgets and App Shortcuts SHALL provide Finnish for the strings in the shared catalog and Finnish shortcut phrases when the device language is Finnish. Counted task labels SHALL use Finnish singular and plural forms.

#### Scenario: Finnish interface strings

- **WHEN** a device uses Finnish
- **THEN** localized native iOS labels, messages and widget strings appear in Finnish

#### Scenario: Finnish task count

- **WHEN** the `%lld tasks` string is formatted for a count of one or more than one
- **THEN** it uses `%lld tehtävä` for one and `%lld tehtävää` for other counts
