## ADDED Requirements

### Requirement: Group header tint
A theme document MAY carry a top-level `groupTint`, a whole number from 5 to 50: the percentage of a project's or section's colour in the tint of its group header, mixed into the surface. It SHALL apply wherever the app draws that tint (project group and section headers in lists and on boards, a kept habit's card in Today) and SHALL leave task rows unchanged. Without the key, the tint SHALL look as it does without a theme. The app and the server SHALL refuse a document whose `groupTint` is anything else, with the same code, and the shared example documents SHALL cover an accepted and a refused value. The tint SHALL be applied with the theme's colours, before the first paint from the device's cache, SHALL not apply under high contrast, and SHALL be written into the page only as that number. The theme's contrast check SHALL measure the header's text on the theme's tint. The key SHALL be in the format's JSON Schema and in a theme template, commented out with the nearest whole percent to the default tint of the theme's side (7 light, 11 dark) while the theme does not set it. The format version SHALL stay 1: an app or server from before this key keeps and ignores it like any unknown top-level key. A theme's tint is part of its document, so it works offline and converges as the theme does.

#### Scenario: Stronger headers
- **WHEN** the chosen theme carries `"groupTint": 35` and All tasks is grouped by project
- **THEN** each project's header is 35 % of its colour on the surface, and the task rows look as before

#### Scenario: No key
- **WHEN** the chosen theme has no `groupTint`
- **THEN** group headers look as they did before

#### Scenario: A value outside the range
- **WHEN** a document carries `"groupTint": 80` or `"groupTint": 0.35`
- **THEN** the app and the server refuse it as invalid and nothing is applied

#### Scenario: High contrast
- **WHEN** high contrast is on with a theme that carries `"groupTint": 35`
- **THEN** group headers use the high-contrast colours, as without the key

#### Scenario: An older app
- **WHEN** an app from before this key receives a theme with `"groupTint": 35`
- **THEN** it applies the theme with the default header tint, and the key is still in the document when it exports or syncs it
