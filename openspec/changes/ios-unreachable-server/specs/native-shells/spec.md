# Spec Delta

## MODIFIED Requirements

### Requirement: Offline start
Once the web app has been loaded once, a shell SHALL open offline and show the app from the service worker's precache with the local data, like the installed web app. Where that origin cannot install a service worker (plain http other than localhost), the shell SHALL keep the same precache itself after a successful load and open from that copy. The Android shell SHALL count a server that does not answer at all while its launch screen shows (a home address seen from another network) as unreachable after a few seconds, and at the latest when the launch screen's cap is reached: it SHALL then open from its copy, with the launch screen staying until the copy's page can be drawn, or show its error screen when it has none, and SHALL NOT leave an empty web view while the system waits for the connection. The iOS shell, whose portable build has no service worker, SHALL open from its web view's copy of the app when the server is unreachable, and, once a page of the server has loaded before, SHALL count a server that does not answer at all within a few seconds of a load at launch, after a retry or after the page's process has ended, as unreachable, like a refused connection or an unreachable host: it SHALL then open from that copy, with the launch screen staying until the copy's page can be drawn, or show its offline screen with a retry when the copy is missing, and SHALL NOT leave an empty web view while the system waits for the connection. Before a page of the server has loaded, and once its copy has been found missing, the iOS shell waits for the server, so a slow server still opens. The first start SHALL need the network and SHALL say so when it is missing.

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

### Requirement: Launch screen until the page shows
A shell SHALL open on a launch screen in the web app's default canvas colour, light or dark with the phone's appearance, and SHALL keep it until the shell has something to show: the page of the server ready to be drawn (in a shell that lists `first-paint`, the web app's first drawn frame; otherwise the end of the page's load), a sign-in page, an error screen or a dialog of the shell. Between the launch screen and what follows, the shell SHALL NOT show an empty web view. On Android the launch screen SHALL carry the app's icon. The launch screen SHALL NOT outlast five seconds from the start of the load: after that the shell shows the web view with whatever it has, so a slow server that has answered still gets the screens it had. The Android shell has two exceptions (see "Offline start"): when the server has not answered at all by then, its error screen replaces the launch screen instead of the web view; and when it opens its stored copy because the server does not answer, the launch screen stays until the copy's page can be drawn, at most five seconds from the copy's load. The iOS shell has the second exception too: when it opens from its web view's copy because the server does not answer, the launch screen stays until the copy's page can be drawn, at most five seconds from the copy's load. The bar colour and icons the shell remembers from the last run (see "System bars follow the app's theme") SHALL appear together with the page, not over the launch screen. The launch screen SHALL need no dependency and no permission. This is presentation only: it reads and writes no task data, works the same offline (a start from the stored copy ends it like any page), and changes nothing that syncs.

#### Scenario: Cold start on Android
- **WHEN** the user taps the app's icon on an Android phone in dark mode with a server configured
- **THEN** the icon shows over the dark canvas colour until the page can be drawn, and the page follows with no blank frame

#### Scenario: Cold start on iPhone
- **WHEN** the user opens the iOS app in light mode with a server configured
- **THEN** the light canvas colour shows until the web app has drawn its first frame, and the page follows with no white web view between them

#### Scenario: A page that keeps loading after its first frame
- **WHEN** the iOS app opens on a web app that has drawn its loading frame while its page has not finished loading
- **THEN** the launch screen goes with that frame, not when the page finishes loading or five seconds have passed

#### Scenario: A slow server
- **WHEN** the server has answered but the page has not loaded five seconds after the start
- **THEN** the launch screen goes and the web view shows what it has, as it did before

#### Scenario: A server that never answers on Android
- **WHEN** the Android app opens and its server has not answered at all
- **THEN** with a stored copy, the launch screen stays until the copy's page can be drawn and Today follows; without one, the error screen replaces the launch screen at the five seconds; the web view never shows empty in between

#### Scenario: A server that never answers on iPhone
- **WHEN** the iPhone app, which has loaded its server before, opens and the server has not answered at all
- **THEN** the launch screen stays until the page from the web view's copy can be drawn, and Today follows with no empty web view in between

#### Scenario: The server cannot be reached
- **WHEN** the load fails and no stored copy can stand in
- **THEN** the launch screen goes at once and the shell's error screen shows, with the text it had

#### Scenario: A login wall answers first
- **WHEN** the first page is a sign-in page of another origin
- **THEN** the launch screen goes when that page has loaded, and the site bar names its host

#### Scenario: A remembered dark theme under a light phone
- **WHEN** the app last ran with a dark theme and the phone's appearance is light
- **THEN** the launch screen is light with the system's status bar icons, and the remembered bar colour and icons appear with the page

#### Scenario: Offline start from the stored copy
- **WHEN** the Android app opens with no network and a stored copy of the web app
- **THEN** the launch screen stays until that copy can be drawn, and Today shows the locally stored tasks
