# Spec Delta

## MODIFIED Requirements

### Requirement: Offline start
Once the web app has been loaded once, a shell SHALL open offline and show the app from the service worker's precache with the local data, like the installed web app. Where that origin cannot install a service worker (plain http other than localhost), the shell SHALL keep the same precache itself after a successful load and open from that copy. The Android shell SHALL count a server that does not answer at all while its launch screen shows (a home address seen from another network) as unreachable after a few seconds, and at the latest when the launch screen's cap is reached: it SHALL then open from its copy, with the launch screen staying until the copy's page can be drawn, or show its error screen when it has none, and SHALL NOT leave an empty web view while the system waits for the connection. The iOS shell, whose portable build has no service worker, SHALL open from its web view's copy of the app when the server is unreachable, and SHALL count a server that does not answer at all within a few seconds of a load at launch, after a retry or after the page's process has ended, as unreachable, like a refused connection or an unreachable host: it SHALL then open from that copy, or show its offline screen with a retry when it has none, and SHALL NOT leave an empty web view while the system waits for the connection. The first start SHALL need the network and SHALL say so when it is missing.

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
- **WHEN** the Android app has no copy of the web app and its server's address does not answer
- **THEN** when the launch screen's five seconds are up, the screen says the server can't be reached, with Try again and Change server

#### Scenario: iPhone with its server switched off behind a VPN
- **WHEN** the user has opened the iPhone app on a server reached over Tailscale and opens it again with that server switched off, where the address never answers
- **THEN** within a few seconds the launch screen gives way to the Today list with the locally stored tasks, and no empty screen shows in between

#### Scenario: iPhone app back from the background
- **WHEN** iOS has ended the iPhone app's page in the background and the server does not answer
- **THEN** the app opens again from its copy within a few seconds, or shows its offline screen with Try again when it has none

#### Scenario: First start offline
- **WHEN** the app is opened for the first time with no network
- **THEN** the first-run screen explains that the first start needs a connection, and retries when the network returns
