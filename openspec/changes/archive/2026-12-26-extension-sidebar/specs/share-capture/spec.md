## ADDED Requirements

### Requirement: Firefox sidebar
The Firefox package of the browser extension SHALL declare a sidebar panel, not opened at install. With a valid server address stored, the sidebar SHALL show the app at that server's origin as a top-level page, following a change of the address without a restart; with none it SHALL show a line asking for the address and a button that opens the extension's settings. The sidebar SHALL need no new permission and make no request of its own. The Chrome package SHALL declare no sidebar.

#### Scenario: Lists beside the page
- **WHEN** the server `https://todo.example.com` is set and the user opens OpenTodo in Firefox's sidebar
- **THEN** the sidebar shows the app at `https://todo.example.com/`, signed in as in a tab

#### Scenario: No server yet
- **WHEN** no server is set and the user opens the sidebar
- **THEN** it asks for the server's address and its Settings button opens the extension's settings; once an address is saved the sidebar shows the app

#### Scenario: Chrome package
- **WHEN** the packages are built
- **THEN** only the Firefox manifest declares `sidebar_action`
