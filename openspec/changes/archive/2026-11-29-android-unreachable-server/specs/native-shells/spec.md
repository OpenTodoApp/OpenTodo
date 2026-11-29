# Spec Delta

## MODIFIED Requirements

### Requirement: Offline start
Once the web app has been loaded once, a shell SHALL open offline and show the app from the service worker's precache with the local data, like the installed web app. Where that origin cannot install a service worker (plain http other than localhost), the shell SHALL keep the same precache itself after a successful load and open from that copy. A server that does not answer at all (a home address seen from another network) SHALL count as unreachable after a few seconds: the shell SHALL then open from its copy before its launch screen goes, or show its error screen when it has none, and SHALL NOT leave an empty web view while the system waits for the connection. The first start SHALL need the network and SHALL say so when it is missing.

#### Scenario: Opened in flight mode
- **WHEN** the user has used the Android app before and opens it with no network
- **THEN** the Today list shows the locally stored tasks, and the sync indicator reads offline

#### Scenario: Server on the local network switched off
- **WHEN** the user has opened the Android app on `http://192.168.1.20:8080` and opens it again with that server switched off
- **THEN** the Today list shows the locally stored tasks, and the sync indicator reads offline

#### Scenario: Home address away from home
- **WHEN** the user has opened the Android app on `http://192.168.1.20:8080` and opens it again on mobile data, where that address never answers
- **THEN** within a few seconds the launch screen gives way to the Today list with the locally stored tasks, the sync indicator reads offline, and no empty screen shows in between

#### Scenario: Home address away from home without a copy
- **WHEN** the app has no copy of the web app and its server's address does not answer
- **THEN** after a few seconds the screen says the server can't be reached, with Try again and Change server

#### Scenario: First start offline
- **WHEN** the app is opened for the first time with no network
- **THEN** the first-run screen explains that the first start needs a connection, and retries when the network returns
