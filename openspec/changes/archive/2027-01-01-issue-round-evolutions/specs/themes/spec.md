## MODIFIED Requirements

### Requirement: System bars follow the theme
The browser and system bar colour SHALL be the active theme's bar colour when it gives one, and otherwise its canvas, light or dark, so an installed app's title bar matches the page (GitHub issue #3996), following the mode and the operating system live. Without a theme, OpenTodo's own look SHALL keep its accent bar in light mode and its canvas in dark mode. In a native shell that offers it, the phone's status and navigation bars SHALL take the same colour with icons that stay legible on it, from the first frame of the shell. The install splash screen and the instance's icons SHALL stay neutral.

#### Scenario: Phone in a dark palette
- **WHEN** the Android app shows a dark palette whose bar colour is its canvas
- **THEN** the status and navigation bars are that colour with light icons, and on the next launch the bars have it before the page is drawn

#### Scenario: Older shell
- **WHEN** a shell without the system bar capability runs a non-default theme
- **THEN** the page is themed and the shell's bars stay as they were

#### Scenario: A light theme without a bar colour
- **WHEN** the installed app runs a light theme whose document names no bar colour
- **THEN** the window's title bar has the theme's canvas, not its accent
