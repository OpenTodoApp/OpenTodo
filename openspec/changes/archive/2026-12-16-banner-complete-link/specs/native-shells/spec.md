## MODIFIED Requirements

### Requirement: A task's page offers the iPhone app
The page served for a task's address, `/task/<id>`, SHALL carry Safari's Smart App Banner tag naming the OpenTodo app for iPhone and iPad. Its argument SHALL be that task's address, with the id escaped to unreserved characters only; when the page's address has `complete` in its query, with any value or none, the argument SHALL end in `?complete`, and no other part of the query SHALL be handed over. The server SHALL add it to the page it sends, naming the configured base URL's origin, and with no base URL configured its tag SHALL carry no argument. The service worker SHALL add the tag to the page it serves from its cache for that address, naming the page's own origin. A trailing slash, an id holding a `/` or a deeper path SHALL get no banner. No other page SHALL carry it, and the page's Content-Security-Policy SHALL be the same as on every other page of the app. The server SHALL make no request for it.

The iOS shell SHALL open the task when it is handed such an address whose scheme, host and port are the configured server's. Handed one that ends in `?complete`, it SHALL open the task's address with `complete` in the web app, which asks whether to complete the task; the shell itself SHALL complete nothing. It SHALL ignore one on any other host or with any other path. The banner changes no data. Offline, a page from the service worker still carries it, and the app opens the task from what it holds, converging when it syncs.

#### Scenario: A calendar link on an iPhone with the app
- **WHEN** a person taps a task's link in a calendar event, and Safari opens `https://todo.example.com/task/abc`
- **THEN** the page shows the banner with Open, and Open brings up the OpenTodo app at task `abc`

#### Scenario: A complete link through the banner
- **WHEN** an NFC tag opens `https://todo.example.com/task/abc?complete` in Safari and the person taps Open on the banner
- **THEN** the banner's argument is `https://todo.example.com/task/abc?complete`, and the app opens task `abc` asking Complete task; nothing is completed until the person answers

#### Scenario: Other query words stay behind
- **WHEN** Safari opens `/task/abc?complete=1&x=y` or `/task/abc?x=y`
- **THEN** the argument is `…/task/abc?complete` or `…/task/abc`

#### Scenario: A link to another server
- **WHEN** the app connected to `https://todo.example.com` is handed `https://other.example.com/task/abc`
- **THEN** it opens nothing

#### Scenario: Other pages
- **WHEN** Safari opens `/today` or a public task page under `/t/`
- **THEN** the page carries no banner tag

#### Scenario: An id that tries to leave the tag
- **WHEN** the address is `/task/x"><script>,app-id=1`
- **THEN** the id stays escaped inside the argument and the page gains no element

#### Scenario: No base URL
- **WHEN** the server has no base URL and Safari opens `/task/abc`
- **THEN** the banner names the app without an argument and opens the app at its start

#### Scenario: From the service worker
- **WHEN** a Safari that has run the web app opens `https://todo.example.com/task/abc` and the worker serves the cached page
- **THEN** the page carries the same tag as the server's copy, naming `https://todo.example.com`
