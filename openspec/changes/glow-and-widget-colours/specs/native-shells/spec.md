## ADDED Requirements

### Requirement: The widgets wear the account's theme
When the account's theme is not OpenTodo's own on either side, the home-screen widgets SHALL take its colours. On Android 12 and later, every widget SHALL draw its surface, text, muted text, accent and the overdue colour from the theme's side it shows: the light side for Always light, the dark side for Always dark, and for a widget that follows the system both, switched by the launcher with the phone's side without a redraw. On iPhone, the home-screen widgets SHALL take the theme's accent and, on iOS 17 and later, its surface, following the phone's side. A new theme SHALL redraw the widgets. With OpenTodo's own theme, before the app has received a theme, and on Android before 12, the widgets SHALL look as before. The priority colours SHALL stay the widgets' own. It reads the theme the app already keeps on the device: offline, the widgets wear the last theme the app received, and nothing is synced or stored on the server.

#### Scenario: A theme of the user's own
- **WHEN** a person with a dark grayscale theme of their own has a Today widget that follows the system, and the phone is dark
- **THEN** the widget's surface, text and ring are the theme's dark surface, text and accent

#### Scenario: The phone turns light
- **WHEN** the phone switches to light while that widget is on the home screen
- **THEN** the widget shows the theme's light side without the app running

#### Scenario: OpenTodo's own theme
- **WHEN** the account uses OpenTodo's theme on both sides
- **THEN** the widgets look exactly as they did before this change

#### Scenario: A new theme
- **WHEN** the person picks another theme in the app
- **THEN** the widgets on the home screen take its colours
