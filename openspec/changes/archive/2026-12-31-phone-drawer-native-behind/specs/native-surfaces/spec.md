## ADDED Requirements

### Requirement: The native list stays behind the phone drawer
With Native screens on a phone, opening the menu from a native list SHALL keep that native list in view behind the drawer. The page SHALL say when the drawer is the only thing over its list (`covered` with `drawer`, for a shell that lists `frame-drawer`). Meanwhile it SHALL draw only the drawer and its scrim, over a clear background. Anything opened over the drawer SHALL cover the list as any overlay does. Screen readers SHALL read the drawer and not the list behind it.

#### Scenario: Menu from the Inbox
- **WHEN** the person opens the menu from the native Inbox
- **THEN** the drawer opens over the native Inbox, and no web Inbox appears behind it

#### Scenario: A dialog from the drawer
- **WHEN** the person opens Something isn't working from the drawer's footer
- **THEN** the page shows the dialog as before, and the native list steps aside

#### Scenario: An older app
- **WHEN** a shell that does not list `frame-drawer` opens the drawer
- **THEN** the page covers its list as before
