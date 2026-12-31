# Spec Delta

## MODIFIED Requirements

### Requirement: Theme choice per light and dark side, synced
Each user SHALL have a theme choice for the light side and one for the dark side, empty by default, meaning OpenTodo Light and OpenTodo Dark. The light side's theme SHALL apply whenever the app is light and the dark side's whenever it is dark; with mode `system` the app SHALL switch between them when the operating system switches. A side SHALL accept only a theme of its kind. A choice naming an unknown, unavailable or invalid theme, or a theme of the other kind, SHALL read as that side's default without writing an op, and SHALL apply once the theme becomes available. Except on a device with its own colours (`appearance-preferences` "Own colours on one device"), the choices SHALL be written as operations on the user's personal data, editable offline with effect at once, converge per side by last writer wins, never apply to another user, and be part of the JSON export and import. Theme choices and theme documents are not user content and SHALL NOT be end-to-end encrypted; the documentation SHALL say so.

#### Scenario: Day and night palettes
- **WHEN** the mode is `system`, the light side is a light palette and the dark side a dark palette, and the operating system turns dark at sunset
- **THEN** the app switches from the light palette to the dark palette without a reload

#### Scenario: Offline and concurrent
- **WHEN** device A chooses one dark theme and device B another, both offline, and both sync
- **THEN** every device ends with the dark-side choice written with the greater timestamp, and a light-side choice made on either device in the meantime is kept

#### Scenario: Unavailable theme
- **WHEN** a device receives a dark-side choice naming a theme it does not have
- **THEN** it shows OpenTodo Dark, writes nothing, and keeps the stored choice

#### Scenario: Export and import
- **WHEN** a user with a light and a dark theme chosen downloads their JSON export and imports it into a new account
- **THEN** both choices are in the export and the new account shows the same themes
