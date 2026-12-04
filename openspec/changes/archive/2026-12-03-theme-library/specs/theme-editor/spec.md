# Spec Delta

## MODIFIED Requirements

### Requirement: Theme template
Settings › Appearance SHALL offer **Download a template** beside New theme, Import, Paste theme and Browse themes, also when the user has no theme of their own and at the limit of 20; the editor's menu SHALL offer **Download as a template** for the theme being edited, and Server › Branding SHALL offer it beside Add from file. A template SHALL be a theme file made on the device, from the theme in use on the side shown (OpenTodo's theme when that cannot be read), the edited draft, or for Branding a new theme from OpenTodo Light. It SHALL be in the accepted format with notes as comments in the user's language: a header saying how to fill it in and import it and where the format is documented, `$schema`, the format version, every key with a note, the seeds, and every token of the format, the ones the theme does not set written as commented lines holding the colour they have now. Removing the comment marker from any one line SHALL keep the file valid. Importing a template unchanged SHALL open a draft that looks like the theme it was made from. The app and the server SHALL accept OpenTodo Light's and Dark's templates, as written and with every commented line set. Settings SHALL link to the format's documentation from Your themes.

#### Scenario: Download and import
- **WHEN** a user with OpenTodo Light chooses Download a template, changes the accent to `#7c3aed` and removes the `//` before `"muted"`, then imports the file
- **THEN** a draft opens named "OpenTodo Light (custom)" with the violet accent and Muted text set to the value the file held, and nothing is saved before Save

#### Scenario: No themes yet
- **WHEN** a user without themes of their own opens Settings › Appearance
- **THEN** Your themes says how to start, and New theme, Import, Paste theme, Download a template and Browse themes are one group of actions that does not touch the next setting, wrapping onto further lines only where the column is too narrow for one, with no control crowded or below the minimum target size

#### Scenario: Nothing leaves the device
- **WHEN** the user downloads a template
- **THEN** it is made on the device, no request is made, and the `$schema` address is not fetched
