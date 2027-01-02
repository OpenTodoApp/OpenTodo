# native-shells Specification

## Purpose
Defines the native shells around the web app: thin, platform-specific apps that load the user's own server, add only what a browser cannot do (system share sheet, device-scheduled reminders, home-screen widgets, biometric unlock, and later a tray and an embedded server), expose a small optional bridge to the web app, and contact nothing but the user's server.

## Requirements

### Requirement: A shell loads the user's server and nothing else
A native shell SHALL load the web app from the server address the user entered, over `https` (or `http` only for `localhost` and private network addresses, with a warning), in a full-screen web view that keeps the app's origin, cookies, local storage, IndexedDB and service worker, exactly like the installed web app. The shell SHALL open network connections only to that server (and, when the web app itself requests them, to the same origin), and, during a sign-in flow that server starts, to the sign-in pages it redirects to. It SHALL collect no usage data, include no analytics, crash-reporting or advertising library, and declare "no data collected" in every store listing. The shell SHALL NOT bundle a copy of the web app: the server serves the app version that matches it.

#### Scenario: Connections stay with the server
- **WHEN** the Android app is used for a session with the device's traffic inspected
- **THEN** every connection goes to the configured server's host and port, or to the sign-in pages of a sign-in flow the server started, and none to any other host

#### Scenario: Server upgraded
- **WHEN** the server is upgraded to a newer release and the Android app is opened
- **THEN** the app loads the new web app from the server without an app update, and the web app's own "Recovery after a server upgrade" behaviour applies

#### Scenario: Plain http to a public host
- **WHEN** the user enters `http://todo.example.com` on the first-run screen
- **THEN** the shell refuses it, explains that a secure address is needed and offers to try `https://todo.example.com`

#### Scenario: Private address over http
- **WHEN** the user enters `http://192.168.1.20:8080`
- **THEN** the shell accepts it after showing that the connection is not encrypted on the way to that address

### Requirement: First-run server screen
On first start, and whenever no server is configured, a shell SHALL show a screen asking for the server address with the device's language, SHALL check the address by requesting the server's health route with the web view's cookies for it, and SHALL name the reason when the check fails (no network, not an OpenTodo server, behind a login page, certificate not trusted, address refused). The shell SHALL request `/api/v1/health` first and, unless that answers as OpenTodo or the connection or certificate failed, `/healthz`, so a server whose proxy answers `/healthz` itself and a server from before `/api/v1/health` both pass. When the health route answers with a redirect to a sign-in page or with a sign-in page refusing access, the screen SHALL say the server is behind a login page and offer to sign in inside the app; when it answers with a web page, the screen SHALL say so and offer the same. Signing in SHALL use the shell's sign-in flow without the bridge and SHALL end, with the check repeated, once the health route answers. A trusted certificate the user installed on the device SHALL be accepted. The address SHALL be changeable later from the shell's own menu, and changing it SHALL discard the web view's storage for the old server only after the user confirms.

#### Scenario: Not an OpenTodo server
- **WHEN** the user enters `https://example.com`
- **THEN** the screen says the address does not answer as an OpenTodo server and keeps the address for editing

#### Scenario: Behind a login page
- **WHEN** the user enters the address of a server whose login wall redirects `/healthz` to its sign-in page
- **THEN** the screen says the server is behind a login page and offers "Sign in here"; after signing in there, the check passes and the app opens the server

#### Scenario: Behind a proxy that answers /healthz
- **WHEN** the user enters the address of a server behind Pomerium, which answers `/healthz` with a plain `OK`
- **THEN** the check passes on `/api/v1/health` and the app opens the server

#### Scenario: A server before 1.0.1
- **WHEN** the user enters the address of a server that has no `/api/v1/health`
- **THEN** the check passes on `/healthz` and the app opens the server

#### Scenario: Self-signed certificate the user trusts
- **WHEN** the home server uses a certificate from a private authority installed in the device's user credentials
- **THEN** the shell accepts the connection, and a certificate the device does not trust is refused with an explanation, never silently accepted

#### Scenario: Change the server
- **WHEN** a signed-in user chooses "Change server" and confirms
- **THEN** the shell forgets the old server's storage, scheduled reminders and widget data, and shows the first-run screen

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

### Requirement: The bridge is optional and versioned
A shell SHALL expose a bridge object `window.opentodoShell` to pages of the configured server's origin only, carrying `bridge` (an integer version, 1 for this change), `platform` (`android`, `ios`, `desktop`), `app` (the shell's version string), `capabilities` (the names the shell implements) and the methods of that version. The web app SHALL use the bridge only when it is present and SHALL behave identically without it; a method a shell does not list in `capabilities` SHALL NOT be called. A shell with a lower bridge version than the web app expects SHALL still work for the capabilities both know, and the web app SHALL show a one-line notice in Settings when the shell is older than the server's minimum.

#### Scenario: Web app in a browser
- **WHEN** the web app runs in an ordinary browser tab
- **THEN** `window.opentodoShell` is undefined and every screen behaves as specified elsewhere

#### Scenario: Bridge on another origin
- **WHEN** the web view shows a page of another origin (a sign-in page during a sign-in flow)
- **THEN** that page has no `window.opentodoShell` and no script of the shell runs in it, and links to other sites outside a sign-in flow (an "Open in maps" link) open in the system browser instead of the web view

#### Scenario: Older shell
- **WHEN** a shell with `bridge: 1` and `capabilities: ["reminders", "share"]` loads a web app that also knows `widgets`
- **THEN** reminders and sharing work, no widget data is published, and Settings says the app is older than this server expects

### Requirement: Share sheet into the capture screen
The Android shell SHALL register as a share target for text, links and files (`SEND` and `SEND_MULTIPLE` for `text/*`, `image/*` and `application/*`). A shared text or link SHALL open the app's capture screen with the same `title`, `text` and `url` the web share target receives; shared files SHALL be handed to the capture screen with the same hand-over the browser extension uses, so the existing limits (at most 10 files, the per-file limit, 100 MB in total, hygiene rules) apply unchanged. Nothing SHALL be saved without the user's confirmation; a share while offline SHALL work like the web app's offline share.

#### Scenario: Share a link from a browser
- **WHEN** the user shares a page from Chrome to OpenTodo
- **THEN** the capture screen opens in the app with the page's title and URL, and saving creates the task with that URL as its origin

#### Scenario: Share two photos
- **WHEN** the user shares two photos from the gallery to OpenTodo
- **THEN** the capture screen lists both as files and the task carries them as attachments after Save

#### Scenario: Share before the server is set
- **WHEN** the app has no server configured and receives a share
- **THEN** the first-run screen opens, and the share continues on the capture screen once the server is saved

### Requirement: Reminders scheduled on the device
A shell SHALL deliver reminders without a push service: the web app, while it runs in the shell, SHALL hand the shell the reminders due in the next 7 days (reminder id, task id, firing time, and the title only when the device's "include task titles" option is on and the account is not encrypted) whenever they change, and the shell SHALL schedule each as an exact alarm and show a system notification at its time, titled from the handed-over title or a generic text in the device's language. The shell SHALL refresh the schedule at least hourly by running the web app briefly in the background, so a reminder created on another device fires on this one. A notification SHALL offer Snooze 10 min and Dismiss, which SHALL act through the web app's own reminder operations (opened in the background), and a tap SHALL open the task. The schedule and the handed-over titles SHALL be stored only in the app's private storage and SHALL be deleted on sign-out, on lock of an encrypted account and when the server is changed.

#### Scenario: Reminder fires with the app closed
- **WHEN** a reminder is due at 15:00, the app was last open at 14:00 and is closed
- **THEN** the phone shows a notification at 15:00 with the task's title (or the generic text), without any push service being involved

#### Scenario: Reminder set on another device
- **WHEN** a reminder for 18:00 is created on the user's laptop at 16:00 and the phone's app stays closed
- **THEN** the phone has scheduled it by 17:00 at the latest and shows the notification at 18:00

#### Scenario: Snooze from the notification
- **WHEN** the user taps Snooze 10 min on the notification
- **THEN** the reminder's firing time moves by ten minutes as one reminder operation that reaches every device, and the notification shows again ten minutes later

#### Scenario: Encrypted account
- **WHEN** the account uses end-to-end encryption and the device is unlocked
- **THEN** the handed-over schedule carries no titles, the notification reads the generic text, and the task opens decrypted on tap

#### Scenario: Locked device
- **WHEN** the user locks the encrypted account on the device
- **THEN** the shell deletes its schedule and shows no reminder until the device is unlocked again

### Requirement: Widgets
The Android shell SHALL offer a Today widget and a quick-add widget (one field opening the app's quick add with the typed text). The Today widget SHALL show today's and overdue open tasks as a list that scrolls, up to the 50 the web app publishes: a header with the count, a button that opens quick add, and the time of the last update; a heading "Earlier" above the overdue tasks and "Today" above the rest when both exist; and per task the title and, when set, its time, its due date (overdue tasks only) and its project. A tap on a task SHALL open it in the app. When the web app's publication says it can complete tasks, each row SHALL have a completion circle: a tap SHALL hide the task from the widget at once and have the web app complete it through its own operations, in a background run of the app, exactly as completing it in the app does (a repeating task moves to its next occurrence). The shell SHALL never write task data itself. Offline, the completion SHALL be stored on the device as an operation and synced with the next sync; it converges with edits on other devices through the op log like any other completion. A task hidden this way SHALL reappear if no publication confirms the completion within 30 minutes. The web app SHALL apply a completion address only in a background run, never in the visible app. The widgets SHALL read only data the web app published through the bridge (the Today list while the app runs or during the hourly refresh), stored in the app's private storage, and SHALL use the theme's colours in light and dark at every size the launcher allows. For an encrypted account the widget SHALL show titles only from a publication made while the device was unlocked, and SHALL show counts only, without completion circles, once the device is locked. The widget SHALL never make a request of its own.

#### Scenario: Today widget after a change elsewhere
- **WHEN** a task is completed on the laptop at 09:00 and the phone's app stays closed
- **THEN** the widget no longer lists it after the next hourly refresh, and the header shows when it was updated

#### Scenario: A long Today list
- **WHEN** the web app publishes 20 tasks for today, two of them overdue
- **THEN** the widget lists all 20 in a list that scrolls, the two overdue ones under "Earlier" with their due date, and the rest under "Today"

#### Scenario: Complete a task from the widget
- **WHEN** the user taps the circle of "Call the plumber" in the Today widget
- **THEN** the row disappears and the count drops by one at once, and the web app completes the task in a background run, so the laptop shows it completed after the next sync

#### Scenario: Complete a task offline
- **WHEN** the phone has no network and the user taps a task's circle in the widget
- **THEN** the completion is stored on the phone as an operation and reaches the server with the next sync, and the widget does not list the task in the meantime

#### Scenario: Complete a repeating task
- **WHEN** the user taps the circle of a task that repeats every week
- **THEN** the task moves to its next occurrence, as completing it in the app does

#### Scenario: An older server
- **WHEN** the web app's publication does not say it can complete tasks
- **THEN** the widget lists the tasks without completion circles

#### Scenario: A completion address in the visible app
- **WHEN** another app opens the visible OpenTodo app at an address asking to complete a task
- **THEN** nothing is completed

#### Scenario: Add from the Today widget
- **WHEN** the user taps the add button in the Today widget's header
- **THEN** the app opens with quick add, and a task exists only after the user confirms

#### Scenario: Nothing left
- **WHEN** the web app publishes no task for today
- **THEN** the Today widget says there is nothing left for today

#### Scenario: Quick add from the widget
- **WHEN** the user types "Call the plumber tomorrow 9am" in the quick-add widget
- **THEN** the app opens with quick add showing that text parsed, and the task exists only after the user confirms

#### Scenario: Locked encrypted account
- **WHEN** the device is locked
- **THEN** the Today widget shows "3 tasks today", no title and no completion circle

### Requirement: Biometric unlock of an encrypted account
On a shell with the `biometric` capability and a device with enrolled biometrics, the unlock screen of an encrypted account SHALL offer "Unlock with fingerprint or face next time" after a successful passphrase unlock. Accepting SHALL store the account key in the shell's private storage, encrypted with a hardware-backed key that can only be used after the device's biometric prompt; the key SHALL never leave the device and SHALL never be sent to the server. The next unlock SHALL offer the biometric prompt first and the passphrase as the alternative. The stored key SHALL be deleted on lock, sign-out, server change, passphrase change, encryption turned off, and when the device's biometric enrolment changes.

#### Scenario: Unlock with a fingerprint
- **WHEN** the user has enabled biometric unlock and opens the locked app
- **THEN** the device's biometric prompt appears, and a successful scan unlocks the account without the passphrase

#### Scenario: Biometrics changed
- **WHEN** a new fingerprint is enrolled on the phone after biometric unlock was enabled
- **THEN** the stored key is unusable, the app asks for the passphrase and offers to enable biometric unlock again

#### Scenario: Passphrase changed elsewhere
- **WHEN** the passphrase is changed on another device and this device next syncs the key record
- **THEN** biometric unlock keeps working, because the account key did not change, and a changed account key (encryption turned off and on again) invalidates it

### Requirement: Shell release and store readiness
CI SHALL build the Android shell on every change under `mobile/` and on every tag, SHALL attach a signed release APK and AAB to tagged releases with the same build provenance as other release assets, and SHALL fail the release when the shell build fails. The repository SHALL hold the store listing texts, the privacy declaration ("no data collected") and the F-Droid metadata so the listings can be published from the repository. The shell's version SHALL be the app's release version.

#### Scenario: Release assets
- **WHEN** the tag `v0.10.0` is pushed and every gate passes
- **THEN** the release carries `opentodo-android-0.10.0.apk` and `.aab` with provenance attestations next to the extension zip

#### Scenario: Change outside mobile
- **WHEN** a pull request changes only server code
- **THEN** the Android job does not run

### Requirement: Follow-up shells share the contract
The iOS shell and the desktop shell SHALL implement the same bridge contract and the same guarantees of this capability (the user's server only, no data collected, optional bridge, no bundled web app except where the desktop shell embeds the server itself), each as its own change (`ios-shell`, `desktop-shell`).

#### Scenario: Web app code is platform-neutral
- **WHEN** the iOS shell later exposes `platform: "ios"` with the same capabilities
- **THEN** the web app's bridge module works without a change, and only the shell-specific folder is new

### Requirement: Sign-in flows stay in the shell
A shell SHALL keep a sign-in flow in its web view: when a navigation on the server's origin is answered with an HTTP redirect to another origin (a login wall in front of the server, or the server's own single sign-on start route on a server that does not announce single sign-on in the system browser), the shell SHALL follow it in the web view, together with the redirects that follow, the pages and form submissions of the origins the flow has visited, and navigations the person did not start. The flow SHALL end when a navigation reaches the server's origin or when the person leaves it; 15 minutes after its last navigation it SHALL stop leading to origins it has not visited. A redirect the shell does not follow SHALL NOT open the system browser and SHALL NOT leave an empty screen: the shell SHALL say that signing in did not continue and offer to sign in again from the server's address. A link the person opens to an origin the flow has not visited, and every link to another origin outside a flow, SHALL open in the system browser. While a page of another origin fills the web view, the shell SHALL show that page's host and a control that returns to the server; back SHALL return to the server when a page of the server came before, and the sign-in pages SHALL NOT stay in the back history once the flow reaches the server. Cookies the flow sets SHALL be kept across restarts of the app. The background run SHALL never follow a navigation off the server's origin and SHALL never open a browser; an expired login-wall session SHALL make it end without effect.

#### Scenario: Server behind a login wall
- **WHEN** the server is behind a login wall whose sign-in page is on another origin, and the person opens the Android app
- **THEN** the wall's sign-in page shows in the app with its host named above it and without `window.opentodoShell`, and after signing in the web app opens with the bridge, and nothing opened in the system browser

#### Scenario: Health route bypassed, the app behind the wall
- **WHEN** the wall lets `/healthz` and `/api/*` through but guards the app's page, so the first-run check passes without signing in
- **THEN** opening the app shows the wall's sign-in page inside the app, and after signing in the web app opens; no browser opens and the screen is never left empty

#### Scenario: Sign-in that cannot continue
- **WHEN** a sign-in page, 15 minutes after the flow's last navigation, redirects to a site the flow has not visited
- **THEN** the shell neither follows it nor opens the browser, and shows that signing in did not continue with "Sign in here", which starts again from the server's address

#### Scenario: Single sign-on in the app
- **WHEN** the person taps "Sign in with" the server's identity provider in the Android app, and the server's health answer does not announce `app_sso`
- **THEN** the provider's sign-in page opens in the app and, once it sends the person back, the person is signed in to the web app in the app

#### Scenario: Leaving a sign-in page
- **WHEN** a sign-in page of another origin is showing and the person taps the close control or back
- **THEN** the app loads the server again and the flow is over

#### Scenario: Link on a sign-in page
- **WHEN** the person taps a link on the provider's page to a site the flow has not visited
- **THEN** that site opens in the system browser and the sign-in page stays

#### Scenario: Restart after signing in
- **WHEN** the person signed in through a login wall and the app is closed and opened again within the wall's session lifetime
- **THEN** the web app opens without the wall asking again

#### Scenario: Wall session expired in the background
- **WHEN** the hourly background run starts after the wall's session expired
- **THEN** it does not follow the redirect, opens nothing and ends; the next time the app is opened, the wall asks inside the app

#### Scenario: Provider refuses web views
- **WHEN** a login wall in front of the server signs in with an identity provider that refuses embedded web views
- **THEN** its error page shows in the app with the way back to the server, and the documentation names the fallbacks (a password or passkey, or a bypass at the wall)

### Requirement: Shared bridge fixtures
The payloads the web app hands a shell (the reminder schedule, the widget data, and their sign-out reset) and the addresses a shell opens the app at (notification buttons, a task, quick add) SHALL be kept as fixture files in the repository, produced from the web app's own code and paired with what a shell must read from each. The web app's tests SHALL fail when the files no longer match what the web app produces, and SHALL check that the web app reads every address in them; each shell's unit tests SHALL parse the same files and build the same addresses.

#### Scenario: The web app renames a payload field
- **WHEN** a change renames `fireAt` in the reminder schedule the web app hands over
- **THEN** the web test fails until the fixtures are regenerated, and with the new fixtures the Android unit tests fail until the shell reads the new field

#### Scenario: The shell changes an address
- **WHEN** a change makes the Android shell open notification actions at another address
- **THEN** the Android unit test of the addresses fails against the shared fixture

### Requirement: Obsidian note links leave the shell
A shell that lists the capability `obsidian-links` SHALL accept, through its external-link method, an Obsidian note link of the exact form the `task-management` "Origin validation" requirement defines (`obsidian://open` with only `vault` and `file`) and hand it to the operating system, which opens Obsidian or does nothing when Obsidian is not installed. Every other `obsidian:` URL, and every other custom scheme, SHALL still be refused; the external-link allow-list otherwise stays `https`, `http`, `mailto` and `tel`, and on Android also a `geo:` point of the form `geo:<lat>,<lon>` or `geo:<lat>,<lon>?q=<lat>,<lon>` with coordinates in range, which the Android shell SHALL hand to the maps app and, when no app opens it, open as the same point on openstreetmap.org in the browser. The shell SHALL NOT navigate its web view to an `obsidian:` URL. The check SHALL be a pure function covered by each shell's unit tests and by the shared bridge fixtures.

#### Scenario: Open a note from the Android app
- **WHEN** the user taps the origin chip of a task whose origin is `{kind: "obsidian", id: "Daily/2026-10-29.md", url: "obsidian://open?vault=Notes&file=Daily%2F2026-10-29"}` in the Android app with Obsidian installed
- **THEN** Obsidian opens the note, and the shell's web view stays on the task

#### Scenario: Another action refused
- **WHEN** the web app, or a page script, calls the external-link method with `obsidian://new?vault=Notes&name=x`
- **THEN** the shell opens nothing and the web view does not navigate

#### Scenario: Obsidian not installed
- **WHEN** the user taps an Obsidian chip on an iPhone without Obsidian
- **THEN** nothing opens, the app stays as it was, and the chip's menu still offers "Copy link"

#### Scenario: Older shell
- **WHEN** a shell released before this change loads a web app that knows `obsidian-links`
- **THEN** the shell does not list the capability, the web app never calls the external-link method with an Obsidian link, and the chip offers "Copy link"

#### Scenario: Open in maps from the Android app
- **WHEN** the user taps "Open in maps" on a task's location with coordinates in the Android app
- **THEN** the phone's maps app opens at that point, or the browser opens it on openstreetmap.org when no maps app is installed, and the web view stays on the task

#### Scenario: Another geo link refused
- **WHEN** a page hands the Android shell `geo:0,0?q=pizza`
- **THEN** the shell opens nothing

### Requirement: System bars follow the app's theme
A shell MAY offer the bridge capability `system-bars`, which lets the web app hand it the bar colour as `#rrggbb` and whether the icons on it must be light. A shell that offers it SHALL colour the phone's status bar (and on Android the navigation bar) with it and SHALL show light icons when the payload asks for them and dark icons otherwise, whatever the phone's own appearance is (on iOS, where the status bar is drawn over the page, the colour SHALL fill the web view's background and under-page area). Choosing the icons SHALL NOT change the appearance the page sees from the system. A shell SHALL remember the last colour and icon choice and apply them at its next launch before the page is drawn, and SHALL ignore a malformed payload. The colour the web app hands over SHALL be the canvas the page draws under the status bar, in light mode as in dark mode (the browser's own bar may keep the accent), so the icons stay readable over it. The web app SHALL hand the colour over whenever the bar colour changes, and SHALL NOT call the method on a shell that does not list the capability. The payload SHALL be part of the shared bridge fixtures.

#### Scenario: Theme change on Android
- **WHEN** the user switches the dark side's theme while the Android app is in dark mode
- **THEN** the status and navigation bars take the new theme's bar colour in the same moment the page changes

#### Scenario: Dark theme under a light system on iPhone
- **WHEN** the iPhone is in light appearance and the user chooses a dark theme in the app
- **THEN** the status bar icons turn light, and a page that follows the system still sees a light system

#### Scenario: Malformed payload
- **WHEN** the shell receives a colour `red` or a payload without `dark`
- **THEN** it keeps its current bars and logs nothing that contains the payload beyond its length

#### Scenario: Fixture changes
- **WHEN** a change renames the `dark` field of the payload
- **THEN** the web fixture test fails until the fixture is regenerated, and then the Android and iOS unit tests fail until the shells read the new field

#### Scenario: Light mode on iPhone
- **WHEN** the iOS app shows Today in light mode with the default theme and any accent
- **THEN** the shell is handed the light canvas colour with dark icons, so the time and status icons are readable

### Requirement: Google Play build without location reminders
Until Google Play approves the app's background-location declaration, the Android app built for Google Play (the AAB) SHALL NOT declare `ACCESS_BACKGROUND_LOCATION`, `ACCESS_FINE_LOCATION` or `ACCESS_COARSE_LOCATION`, SHALL NOT list the `geofences` bridge capability, SHALL never ask for location, and SHALL add `store: 'play'` to the bridge object. In that app, Settings → Notifications → Location reminders SHALL show no switch and say that location reminders come to the Google Play version later and that the app from GitHub or F-Droid has them. The APK published on GitHub and built by F-Droid SHALL keep the three permissions and the capability, and its build SHALL stay the reproducible one F-Droid verifies. CI SHALL read the built AAB's and APK's manifests and fail when the AAB declares any of the three permissions or the APK lacks one. This requirement touches no synced data: nothing is stored, and offline behaviour and convergence are unchanged.

#### Scenario: Play app
- **WHEN** a person opens Settings → Notifications in the Android app installed from Google Play
- **THEN** Location reminders reads "Location reminders come to the Google Play version later; the GitHub/F-Droid app has them." with no switch, and Android never asks for location

#### Scenario: GitHub or F-Droid app
- **WHEN** a person opens the same card in the app from GitHub or F-Droid
- **THEN** the switch "On this phone" is there as before, and the APK declares background location

#### Scenario: The permission slips into the bundle
- **WHEN** a change makes the AAB declare `ACCESS_BACKGROUND_LOCATION` again, or removes it from the APK
- **THEN** the Android CI job fails and names the permission and the build

### Requirement: Microphone for voice capture
The Android shell SHALL declare `RECORD_AUDIO`, and `MODIFY_AUDIO_SETTINGS`, without which the web view opens no microphone, and SHALL ask for it the first time the web app records, and not before. Each shell SHALL grant audio capture only when the asking frame is a page of the configured server (on iOS, the top-level page too), so a frame of another site embedded in the server's page is refused, and SHALL NOT grant the camera from that request; where the web view decides a request as a whole (iOS), a request that also asks for the camera SHALL be refused. A page of another origin SHALL be refused without a prompt, and the iOS shell SHALL grant the server's page without WebKit's own prompt, iOS asking only once for the app's microphone. The first-run sign-in screen SHALL refuse every capture request. Both shells' decisions SHALL be checked against one fixture, `mobile/android/app/src/test/resources/microphone/cases.json`. The microphone feature SHALL NOT be required, so a device without one can still install the app. The web app SHALL ask the shell before it records when the shell lists the `microphone` capability, and SHALL keep today's behaviour when it does not.

#### Scenario: First dictation
- **WHEN** the person taps the microphone in the Android app and has not allowed it
- **THEN** Android asks for the microphone, and allowing it lets the page record

#### Scenario: Another origin
- **WHEN** a page of another origin loaded in the shell asks for the microphone
- **THEN** the shell refuses and Android does not ask

#### Scenario: Already allowed
- **WHEN** the person has already allowed the microphone and taps it again
- **THEN** Android does not ask again and the page records

#### Scenario: Server speech service in the app
- **WHEN** the person has allowed the microphone, chose **This server's speech service** and taps the microphone in Quick Add
- **THEN** Android shows its microphone indicator and the page records, as in Chrome on the same phone

#### Scenario: Another origin on iOS
- **WHEN** a sign-in provider's page loaded in the iPhone app asks for the microphone
- **THEN** the app refuses and nobody is asked

#### Scenario: Another site's frame in the server's page
- **WHEN** a frame of another site embedded in the server's page asks for the microphone
- **THEN** the shell refuses, without a prompt

#### Scenario: The server's page on iOS
- **WHEN** the person has allowed the iPhone app the microphone and taps the microphone in Quick Add
- **THEN** the page records, with no further prompt from the web view

### Requirement: The iOS bridge exists on every server
The iOS app's bridge (`window.opentodoShell` and its message handler) SHALL exist on the pages of the configured server's origin in every build, whatever that server's host. The portable build, which is the one published through TestFlight and the App Store, SHALL NOT declare `WKAppBoundDomains`, not even a placeholder, because WebKit denies user scripts, `evaluateJavaScript` and message handlers outside the declared domains as soon as the key is present. Only a one-server build SHALL declare app-bound domains, and only the hosts its builder names. The page-side origin check SHALL compare against what `location.origin` prints, which leaves out only the scheme's own default port. The message handler's origin check SHALL read the port WebKit reports for a frame's security origin as 0 as the scheme's own default port (443 for `https`, 80 for `http`), never as another port, so a server on its standard port is answered. The iOS tests SHALL load a page from a server on an ordinary host in the real shell and check that the page sees the bridge.

#### Scenario: Widget and reminders on a self-hosted server
- **WHEN** a person installs the App Store build, connects it to `https://todo.example.com` and signs in
- **THEN** the page sees `window.opentodoShell` with `platform: "ios"`, the Today widget shows that day's tasks, and Settings offers the phone's reminders instead of the browser's push text

#### Scenario: The portable build declares no app-bound domain
- **WHEN** the app is built without `OPENTODO_APP_BOUND_HOST`
- **THEN** its Info.plist has no `WKAppBoundDomains` key and no navigation is limited to app-bound domains

#### Scenario: One-server build
- **WHEN** the app is built with `OPENTODO_APP_BOUND_HOST=todo.example.com` and connected to `https://todo.example.com`
- **THEN** its Info.plist lists that host, the web view limits navigation to it, the bridge exists, and the app starts offline from the precache after one online start

#### Scenario: A port that is not the scheme's default
- **WHEN** the configured server is `https://todo.example.com:80`
- **THEN** the bridge's origin check expects `https://todo.example.com:80`, the origin the page reports, and the bridge exists

#### Scenario: A server on the standard port
- **WHEN** the configured server is `https://todo.example.com` and its page calls the bridge, and WebKit reports the frame's security origin as `https`, `todo.example.com`, port 0
- **THEN** the message handler answers the call: links open in Safari, the widget is published, and reminders and the test notification are scheduled

#### Scenario: Port 0 is never another port
- **WHEN** the configured server is `https://todo.example.com:8443` and a frame of `https://todo.example.com` (port 0) calls the bridge
- **THEN** the call is refused

### Requirement: The iOS first-run screen shows the address it uses
The iOS app's first-run screen SHALL show the scheme of the address it will open. An address typed without a scheme SHALL be reached over `https` and SHALL appear in the field as the `https://` origin the app uses once the person leaves the field or connects, never only internally. Plain `http` SHALL be used only when typed, and while a local `http` address is in the field the screen SHALL say that the connection is not encrypted. A host name typed in Unicode SHALL be sent in its ASCII (Punycode) form on every supported iOS version. The Connect button SHALL look and be active as soon as the address is well-formed and SHALL look and be inactive, also to VoiceOver, while it is empty or unusable. After connecting, Settings → About SHALL show the exact server address the app uses under the app's own row. The check SHALL request only the address shown and SHALL NOT follow redirects; nothing on this screen touches task data, so it has no offline or convergence behaviour of its own.

#### Scenario: No scheme typed
- **WHEN** the person types `todo.example.com` and taps Connect
- **THEN** the field shows `https://todo.example.com` and the health check goes to that https address only

#### Scenario: Local http typed on purpose
- **WHEN** the person types `http://192.168.1.20:8080`
- **THEN** the screen says the connection is not encrypted and Connect is active

#### Scenario: Connect follows the address
- **WHEN** the field is empty or holds `not an address`
- **THEN** Connect is drawn and announced as inactive, and it becomes active once the field holds a well-formed address

#### Scenario: The address after connecting
- **WHEN** a connected person opens Settings → About in the iOS app
- **THEN** the "OpenTodo for iOS" row shows the server address the app opened, such as `https://todo.example.com`

### Requirement: Completed widget
The Android app and the iOS app SHALL each offer a **Completed** home-screen widget beside the Today widget, showing the number of tasks the person completed today and a bar per day for the last 7 days, scaled to the busiest of them, with a one-letter weekday under each bar and the time of the last update; a tap SHALL open Statistics. It SHALL read only data the web app published through the bridge with the Today list: today's count and the 7-day series (days and numbers only, never task content), counted by the same rules as Statistics from the same local rows, and stored in the app's private storage (on iOS, the app group the widget shares with the app). The widget SHALL never make a request of its own. While an encrypted account is locked, the web app SHALL publish today's count alone, and the widget SHALL show that count and say it is locked, without bars. A publication from a web app that publishes no completions SHALL leave the widget asking the person to open the app. The bars SHALL use the theme's accent and track colours as the launcher (on iOS, the system) resolves them for light and dark. Completing a task from the widget is out of scope.

#### Scenario: A day's completions appear
- **WHEN** the person completes three tasks today and the web app publishes
- **THEN** the Completed widget shows today's count as three, today's bar is the highest of a week in which no day had more, and the update time is shown

#### Scenario: Recent days as bars
- **WHEN** the widget is shown after a publication
- **THEN** it draws seven bars, oldest on the left, each labelled with its weekday's letter, without making any request, and reads them aloud as each weekday and its count

#### Scenario: The same count as Statistics
- **WHEN** a task completed today is in a project shared with the person and was completed by someone else
- **THEN** the widget counts it exactly as Statistics' Completed does for today

#### Scenario: Locked encrypted account
- **WHEN** the account is encrypted and the device is locked
- **THEN** the web app publishes today's count only, and the widget shows that number and "Locked: today's count only", without bars

#### Scenario: An older web app
- **WHEN** the stored publication has no completions
- **THEN** the widget asks the person to open OpenTodo once

### Requirement: Position for the web app
The Android shell SHALL answer a page's request for the device's position: for a page of the configured server it SHALL ask Android for location (precise or approximate) the first time, and not before, and SHALL give the page the position when either is allowed; it SHALL refuse a page of any other origin without a prompt, and SHALL NOT let the web view keep the answer, so a later refusal in the system settings holds. The Google Play build, which declares no location permission, SHALL refuse without asking. The decision SHALL be a pure function covered by the shell's unit tests. This requirement touches no synced data: the position goes only to the page, which writes it as an ordinary location edit, offline as online.

#### Scenario: Use my location in the Android app
- **WHEN** the person chooses "Use my location" in the Android app for the first time and allows location
- **THEN** Android asks once, and the task's location gets the device's coordinates

#### Scenario: Location refused
- **WHEN** the person refuses Android's location prompt
- **THEN** the editor says the browser did not share the position and nothing is written

#### Scenario: Another origin
- **WHEN** a page of another origin loaded in the shell asks for the position
- **THEN** it is refused and Android does not ask

### Requirement: A shell's pull to refresh yields to the web app
A shell that has its own pull to refresh, which reloads the page (the iOS shell), SHALL list the bridge capability `pull-refresh` in its visible app. A web app that handles a pull down itself (app-shell "Pull down to sync on a touch device") SHALL call the bridge method `pullHandled`, without arguments, on every page load in such a shell, and SHALL NOT call it in a shell that does not list the capability. From that call until another page loads in the web view, the shell SHALL NOT offer its own pull to refresh, so one pull never both syncs and reloads. When another page loads (a reload, a sign-in page, a web app of an older server), the shell's pull to refresh SHALL be back until that page calls the method. A shell without a pull to refresh (the Android shell) SHALL NOT list the capability. The bridge version SHALL stay 1, and the call SHALL be part of the shared bridge fixtures. The call hands over no data, works offline and stores nothing.

#### Scenario: Current web app in the iOS app
- **WHEN** the iOS app shows a web app that handles the pull, and the user pulls Today down
- **THEN** the web app syncs and shows its own mark, the shell's refresh control does not appear, and the page is not reloaded

#### Scenario: Older server
- **WHEN** the iOS app loads the web app of a server that does not know `pullHandled`
- **THEN** the method is never called and pulling down reloads the page, as before

#### Scenario: A sign-in page
- **WHEN** the web view leaves the web app for a sign-in page of another origin
- **THEN** the shell's pull to refresh is back on that page

#### Scenario: Android
- **WHEN** the web app runs in the Android shell
- **THEN** `pull-refresh` is not listed, `pullHandled` is not called, and the web app's pull to sync works by itself

### Requirement: The notification permission is asked with the first reminder
A shell with the `reminders` capability SHALL ask for the phone's notification permission only while the app is visible and only when it is handed a schedule with at least one reminder, and SHALL NOT ask at launch, from a background run, or again after the user answered. A background run that is handed reminders without the permission SHALL answer that notifications are not allowed yet and leave the question to the visible app, which is handed the schedule again whenever it opens. The web app SHALL treat an answer from a background run as no answer: it SHALL NOT turn the device's setting off because of it. Nothing here changes task data or needs the network.

#### Scenario: First reminder on a fresh install
- **WHEN** the user installs the app, signs in, and adds a task with a reminder for tomorrow
- **THEN** the phone asks to allow notifications at that moment, and after Allow the reminder fires tomorrow with the app closed

#### Scenario: No reminders yet
- **WHEN** the user signs in to an account without any reminder in the next seven days
- **THEN** the phone asks nothing

#### Scenario: A background run comes first
- **WHEN** a reminder arrives from another device during a background run, before the user was ever asked
- **THEN** nothing is asked and the setting stays on, and the phone asks the next time the app is opened

#### Scenario: The user says no
- **WHEN** the user answers the phone's question with Don't allow
- **THEN** the device's setting reads Off with the explanation, reminders still appear inside the app, and the phone is not asked again until the user turns the setting on

### Requirement: Exact alarms are asked for with an explanation
On Android, a shell SHALL NOT open the system's alarm settings by itself. When exact alarms are not allowed it SHALL schedule inexact alarms and answer `exact-denied`, and a shell MAY offer the bridge capability `alarm-settings`, whose method opens the system page where the user allows them, only from the visible app. The web app SHALL then say once per device, where the user is, that reminders can arrive a few minutes late, with an action that opens that page when the capability is listed, and SHALL keep the same notice and action in Settings → Notifications while exact alarms are not allowed. After the user allows them the shell SHALL schedule the stored reminders exactly without waiting for the next hand-over.

#### Scenario: New install on Android 14
- **WHEN** the first reminder is handed over on a phone that refuses exact alarms
- **THEN** the app stays where it is, shows the notice once with Allow, and the reminder is scheduled inexactly

#### Scenario: Allow
- **WHEN** the user taps Allow, turns on Alarms & reminders for OpenTodo and returns
- **THEN** the stored reminders are exact, and the notice is gone from Settings

#### Scenario: A shell without the capability
- **WHEN** the web app runs in an older shell that answers `exact-denied` and does not list `alarm-settings`
- **THEN** the notice says where the setting is in Android's settings and offers no button

### Requirement: A background run ends when the app is done
A shell that runs the web app in the background MAY offer the bridge capability `background` to that run. The web app, in a run that lists it, SHALL tell the shell it is done once it has synced, or found it cannot (offline, signed out, a locked encrypted account), and has handed over the reminders and the widget data that follow from it. The shell SHALL end the run then, and SHALL end it by itself after a limit of at least 60 seconds on Android and within the time iOS grants when nothing is heard. A run that performs a notification action SHALL be done only after the action's operation is stored on the device, and SHALL count the action as stored only when it was: when writing it fails, when Done finds neither the reminder nor its task on the device, or when the action has not been stored by the time the web app says it is done, the web app SHALL tell the shell then that the action did not apply, and an action still waiting SHALL then write nothing. Done on a task already completed, deleted or moved on elsewhere has nothing left to do and counts as stored. The Android shell SHALL run a notification action again, at most five runs in all and over at least a quarter of an hour, when the web app says it did not apply, or when the run's page did not load (no network, the server down or answering an error); a page that loaded and said nothing (an older web app) SHALL end the run as before, without a repeat. After the last run the action is given up: a reminder or task that is gone stays as it is, and a due reminder still shows in the app. The notification SHALL still go at the tap. A notification action SHALL name the firing it answers (for a location reminder, the crossing), and Done on a repeating task SHALL write nothing when one of the series' occurrences was completed at or after that firing, on this device or another: a Done applied once is not applied again by a repeat, for time, absolute, deadline and location reminders alike. Offline, a run stores the action on the device as before and it goes out with the next sync. A run SHALL change nothing but through the web app's own operations, so an interrupted run loses nothing: what it did not send goes out with the next sync.

#### Scenario: A quick refresh
- **WHEN** a background run syncs and hands over the schedule in four seconds
- **THEN** the run ends then, not after its limit

#### Scenario: A slow server
- **WHEN** the sync of a background run takes 40 seconds on Android
- **THEN** the run lasts until the schedule is handed over, and a reminder set on another device is scheduled

#### Scenario: Offline
- **WHEN** a background run starts without a connection
- **THEN** the web app hands over what the device already knows, says it is done, and the run ends

#### Scenario: An older web app
- **WHEN** the server's web app does not know the capability
- **THEN** the run ends at its limit, as before

#### Scenario: A Done that did not apply is run again
- **WHEN** the user taps Done on a repeating task's notification while the phone cannot load the app (the server does not answer and nothing is cached)
- **THEN** the notification goes, the Android app runs the action again later, and once a run stores it the occurrence is completed and the series moves on, on every device after sync

#### Scenario: The reminder is not on the device
- **WHEN** a background run opened for Done finds neither the reminder nor its task on the device
- **THEN** it writes nothing, says the action did not apply and ends at once, and the Android app runs it again, five runs at most; after the last run the action is given up

#### Scenario: A Done applied once is not applied again by a repeat
- **WHEN** Done on an absolute reminder of a daily task was stored, but the Android app runs it again (the first run was cut off before it reported, or the task was completed on another device after the firing)
- **THEN** the repeat writes nothing: the occurrence of that firing is completed once and the task moves on by one day only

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

### Requirement: Reminders by push through UnifiedPush
The Android shell MAY offer the bridge capability `push`: it registers with the UnifiedPush distributor the user chose, and hands the web app a Web Push subscription (the endpoint the distributor gave, and a public key and secret the shell made on the phone). The web app SHALL subscribe the device with it on the user's server, exactly as a browser is subscribed, and SHALL do so only when the user turned push delivery on, the server offers push, and the shell lists the capability. The shell SHALL keep the private key on the phone, never hand it to the page, and SHALL use no push service of its own and no service the user did not choose.

When the distributor delivers a message, the shell SHALL decrypt it on the phone (RFC 8291), and for a reminder SHALL show the same notification, with the same actions, as a reminder scheduled on the device, without the web app running. A reminder SHALL alert once: when both the device's schedule and a push carry it, the second SHALL replace the first without another sound. A message that cannot be decrypted or is not a reminder SHALL show nothing. After a message the shell SHALL refresh in the background, so its schedule and widgets follow.

When the distributor gives a new endpoint, the shell SHALL keep it and the web app SHALL subscribe it at its next run; when the distributor unregisters the app, or the user turns push delivery off, signs out or changes servers, the shell SHALL forget the registration and its keys and the web app SHALL remove the device's subscription from the server. Reminders scheduled on the device SHALL keep working with or without push. Nothing here writes task data: a notification's actions are the web app's own operations, which apply on the device, work offline and converge like any other.

The subscription the shell hands over and a message the server encrypts for it SHALL be part of the shared bridge fixtures, written by the server's own encryption.

#### Scenario: A reminder set on another device a minute ago
- **WHEN** push delivery is on, the Android app is closed, and a reminder due in two minutes is added on a computer
- **THEN** the phone shows the reminder at its time, with Done, Snooze 10 min and Dismiss, although the phone never refreshed in between

#### Scenario: Scheduled on the phone and pushed
- **WHEN** a reminder is both in the phone's schedule and pushed by the server at the same time
- **THEN** the phone alerts once and shows one notification

#### Scenario: No distributor
- **WHEN** no UnifiedPush app is installed
- **THEN** the shell reports that push is unavailable, the setting says a UnifiedPush app is needed, and reminders scheduled on the phone work as before

#### Scenario: The distributor rotates the endpoint
- **WHEN** the distributor gives the app a new endpoint while the app is closed
- **THEN** the next background run subscribes the new endpoint on the server and removes the old one, and reminders in between still fire from the phone's schedule

#### Scenario: Sign-out
- **WHEN** the user signs out
- **THEN** the device's subscription is removed from the server, the shell unregisters from the distributor and deletes its keys, and a later message for that registration shows nothing

#### Scenario: A message the app cannot read
- **WHEN** the distributor delivers bytes that do not decrypt with the app's keys
- **THEN** nothing is shown and nothing of the message is logged beyond its length

#### Scenario: Encrypted account
- **WHEN** the account is end-to-end encrypted
- **THEN** the pushed reminder carries no task name, the notification reads the generic text, and the task opens decrypted on tap

#### Scenario: Fixture
- **WHEN** the server's encryption changes how it writes a message
- **THEN** the server test that writes the fixture fails until it is regenerated, and then the Android unit test fails until the shell decrypts the new form

### Requirement: Saving a file from the app
When the web app saves a file in a shell, the shell SHALL open the phone's save dialog with the file's name and write the file where the user chooses. In the iOS shell, an image or a PDF SHALL be shown in the system's preview (Quick Look) instead, whose share button saves or sends it; the server's content type decides, a file the server sends as `application/octet-stream` and an SVG image SHALL get the save dialog as before, and the preview SHALL not edit the file. In a shell, the web app SHALL request an attachment of a type the server serves inline without asking for a download, so the server sends its real type, unless the user chose Download. This SHALL hold for a file the web app makes on the device (a recovery key, recovery codes, an export of tracked time, a theme, a decrypted attachment) and for a file it fetches from the user's server (an export, an attachment, a server archive), and for no other address. A file SHALL be written whole or not at all: when the user cancels, storage runs out or the transfer breaks, nothing partial SHALL remain and the web app SHALL be able to tell the user it was not saved. The shell SHALL keep no copy after the save ends. Saving works offline for files made on the device, changes no task data and syncs nothing. A shell MAY offer the bridge capability `files` for files made on the device; the web app SHALL use it only when listed and SHALL otherwise save as a browser does. Its payload SHALL be part of the shared bridge fixtures.

#### Scenario: Recovery key on Android
- **WHEN** the user taps Download on the recovery key in the Android app
- **THEN** the save dialog opens with `opentodo-recovery-key.txt`, and the chosen folder holds the file with the key after the user confirms

#### Scenario: Export from the server on iPhone
- **WHEN** the user taps Download export (JSON) in the iOS app
- **THEN** the save dialog opens with `opentodo-export.json` and the file the server sent is saved, fetched with the app's own session

#### Scenario: Cancelled
- **WHEN** the user closes the save dialog without choosing a place
- **THEN** no file is written, the shell keeps no copy, and the app stays where it was

#### Scenario: Offline
- **WHEN** the phone is offline and the user downloads the recovery codes
- **THEN** the file is saved, since it is made on the device

#### Scenario: A foreign address
- **WHEN** a page asks to download from a host that is not the user's server
- **THEN** the shell saves nothing and treats the address as any foreign link

#### Scenario: A shell without the capability
- **WHEN** the web app runs in a shell that does not list `files`
- **THEN** it does not call the method and saves the way it does in a browser

#### Scenario: An image attachment on iPhone
- **WHEN** the user opens a photo attached to a task in the iOS app
- **THEN** the photo is shown in the system's preview, and its share button saves it to Photos or Files; closing the preview leaves no copy in the app

### Requirement: Back stays inside the Android app
On Android, Back SHALL first close what the web app has open (a dialog, a sheet, a task), then go back in the app's history. On any in-app phone screen with no blocking overlay and the drawer closed, the app SHALL handle a completed left-edge system gesture before traversing history. It SHALL open the drawer on the current screen without going back. When the drawer is already open, a completed left-edge system gesture SHALL close only the drawer, keep the current screen and consume the gesture. After giving blocking overlays priority, a right-edge swipe or Back button press SHALL close an open phone drawer before consulting navigation history. The current screen SHALL stay in the foreground. With the drawer closed, a later Back SHALL traverse history or leave the app from its first screen. Where the sidebar is a column (a tablet), Back on the first screen SHALL leave the app. A cancelled gesture SHALL do nothing and SHALL NOT affect the next Back. These rules SHALL hold after returning to the app from the launcher. The shell SHALL ask the page through the `root-back` capability with the cancellable left-swipe or drawer-dismissal event; a page that declines or takes longer than 500 ms SHALL fall back to ordinary Back navigation. Before it leaves from its first screen, the shell SHALL tell the page with the original Back event marked as leaving: the page SHALL go to the start view and not hold the shell, and a page from before the mark SHALL do what it always did with that event, so the updated APK with an older web app keeps its behavior. A previous APK and the updated web app SHALL keep the behavior of the original Back event. The scripts and answers SHALL be part of the shared bridge fixtures. There are no data writes.

#### Scenario: Back after returning
- **WHEN** the user leaves the first screen with Back, reopens from the launcher, opens a task and presses Back
- **THEN** the task closes and the app stays on the first screen

#### Scenario: Back on the first screen
- **WHEN** the user completes a left-edge system Back gesture on the first screen with its phone drawer closed
- **THEN** the sidebar opens and the app stays

#### Scenario: Back with that sidebar open
- **WHEN** the user presses Back or swipes from the right with the left-swipe drawer open
- **THEN** the sidebar closes and the app stays on the same screen. The next Back follows the regular history or goes to the background if there is no previous screen

#### Scenario: A sidebar opened with the menu button
- **WHEN** the user opens the sidebar with the menu button on the first screen and presses Back
- **THEN** the sidebar closes and the app stays on that screen

#### Scenario: An older web app or shell
- **WHEN** the page does not answer within 500 ms, or the OS does not report a swipe edge and the drawer is closed
- **THEN** Back on the first screen goes to the background

#### Scenario: The updated app with an older server
- **WHEN** the web app knows only the original Back event, and the person presses Back or swipes from the left edge on the first screen
- **THEN** the menu opens and the app stays, and the next Back leaves, as before

#### Scenario: A server whose page closes the menu but does not know the app is leaving
- **WHEN** Back on the app's first screen opened the menu of such a page and Back is pressed again, with no touch in between
- **THEN** the menu closes and the app leaves; the two do not take turns

#### Scenario: Ordinary Back on the first screen
- **WHEN** the user presses the system Back button or completes a right-edge system Back gesture on the first screen with no overlay
- **THEN** the app goes to the background and the sidebar stays closed

#### Scenario: Left swipe after navigating
- **WHEN** the user navigates from Inbox to another phone screen and completes a left-edge system gesture with the sidebar closed
- **THEN** the sidebar opens on the current screen and closing it with Back leaves that screen in place

#### Scenario: Left swipe with the drawer open
- **WHEN** the user completes a second left-edge system gesture after opening the sidebar on any phone screen
- **THEN** the sidebar closes, the current screen stays visible and the app stays in the foreground
- **AND** a later right-edge swipe or Back button press follows the existing Back behavior

### Requirement: Haptic feedback through the shell
A shell MAY offer the bridge capability `haptics`: the web app names a kind of feedback, `tick` or `success`, and the shell plays the platform's own feedback for it, following the phone's system setting for touch feedback and needing no permission. A shell SHALL ignore a kind it does not know. The web app SHALL give `success` when a task is completed and `tick` when a long press lifts a row, only while the device's haptics preference is on; in a shell that lists the capability it SHALL use the bridge, and elsewhere it SHALL keep the browser's vibration. The Appearance preference SHALL be shown wherever either way is available. The kinds SHALL be part of the shared bridge fixtures.

#### Scenario: Completing a task on iPhone
- **WHEN** the user completes a task in the iOS app with haptics on
- **THEN** the phone gives its success feedback once

#### Scenario: Haptics off
- **WHEN** the user turned haptics off in Appearance on this device
- **THEN** the web app does not call the shell and nothing is felt

#### Scenario: Unknown kind
- **WHEN** a newer web app hands an older shell the kind `warning`
- **THEN** the shell does nothing and reports no error

### Requirement: Done from a reminder notification
A reminder notification SHALL offer Done in both shells, next to Snooze 10 min and Dismiss. Done SHALL complete the reminder's task through the web app's own task operation, so it applies on the device at once, works offline, and reaches every device when the phone next syncs; a repeating task SHALL move to its next occurrence as it does in the app. On an encrypted account that is locked, Done SHALL open the app at its unlock screen and complete nothing until the user unlocks.

#### Scenario: Done on iPhone
- **WHEN** a reminder notification shows on an iPhone and the user taps Done
- **THEN** the task is completed, the notification is gone, and the completion appears on the user's other devices after the next sync

#### Scenario: Done offline
- **WHEN** the phone is offline and the user taps Done
- **THEN** the task is completed on the phone and the operation is sent when the phone is online again, converging with edits made elsewhere

#### Scenario: Locked account
- **WHEN** the encrypted account is locked and the user taps Done
- **THEN** the app opens at the unlock screen and the task stays open

### Requirement: No link previews in the iOS shell
The iOS shell SHALL NOT show the system's link preview when a link in the web app is held: a long press never lifts a browser preview of a page out of the app. Tapping a link SHALL behave as before (the server's own addresses stay in the shell, others open in the browser), and a link in content SHALL still be copyable. This is presentation only: nothing is stored or synced, and it is the same offline.

#### Scenario: Holding a link in a note
- **WHEN** the user holds a finger on a link in a task's notes in the iOS app
- **THEN** no preview of the linked page appears, and the link can still be copied

#### Scenario: Tapping still opens
- **WHEN** the user taps a link to another site in a comment
- **THEN** it opens in the system browser as before

### Requirement: No native overscroll effect on Android
The Android shell SHALL NOT draw the platform's overscroll glow or stretch over the page; the page's own scrolling decides what happens at an edge. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: The end of a list
- **WHEN** a person flings to the end of a long list in the Android app
- **THEN** no glow or stretch appears

### Requirement: Haptic kinds for outcomes and selection
The shells SHALL accept the haptic kinds `warning`, `error` and `selection` besides `tick` and `success`, map each to the platform's own feedback, and play `tick` for a kind they do not know. On a device without haptics, nothing SHALL play. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: An older shell
- **WHEN** the page asks a shell that knows only `tick` and `success` for `selection`
- **THEN** the shell plays `tick` and reports no error

### Requirement: A status bar tap reaches the page
The iOS shell SHALL deliver a tap on the status bar to the page as a scroll-to-top event and SHALL list the `scroll-top` capability. The web view itself SHALL NOT scroll in response. Shells without the capability SHALL behave as before. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: A tap on the status bar in the iPhone app
- **WHEN** a person scrolled far down the Inbox in the iPhone app and taps the status bar
- **THEN** the page receives one scroll-to-top event and the web view does not move

### Requirement: The web app says when its first frame is drawn
A shell that keeps its web view hidden until the page shows (the iOS and Android shells) SHALL list the bridge capability `first-paint` in its visible app. The web app SHALL call the bridge method `painted`, without arguments, once per page load, after its first frame with the app's own content (the loading skeleton or a screen) has been drawn, and SHALL NOT call it in a shell that does not list the capability. On that call the shell SHALL show its web view at once, whether or not the page has finished loading. A web app of a server that does not know the method leaves the shell showing it when the page has loaded, as before. The background run SHALL NOT list the capability, and a call from it SHALL show nothing. The bridge version SHALL stay 1, and the call SHALL be part of the shared bridge fixtures. The call hands over no data, works offline and stores nothing.

#### Scenario: The first frame ends the launch screen
- **WHEN** the iOS app opens and the web app draws its loading skeleton while a script or font of the page is still loading
- **THEN** the web app calls `painted` and the web view shows with the skeleton, before the page has finished loading

#### Scenario: An older server
- **WHEN** the iOS app loads the web app of a server that does not know `painted`
- **THEN** the web view shows when the page has loaded, or after five seconds

#### Scenario: The first frame ends the launch screen on Android
- **WHEN** the Android app opens and the web app draws its first frame while an image of the page is still loading
- **THEN** the web app calls `painted` and the web view shows, before the page has finished loading and before the five-second cap

#### Scenario: A shell without the capability
- **WHEN** the web app runs in a browser, or in a background run of a shell
- **THEN** `first-paint` is not listed and `painted` is not called

### Requirement: No keyboard accessory bar in the iOS app
The iOS shell SHALL NOT show the web view's keyboard accessory bar above the on-screen keyboard. If the platform changes so it cannot be removed, the app SHALL keep working with the bar. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: Editing a title in the iPhone app
- **WHEN** a person taps a task title to edit it in the iPhone app
- **THEN** the keyboard opens without the previous, next and Done bar

### Requirement: The web app follows the system text size
A shell SHALL let the web app follow the system text size and SHALL NOT scale the page's text a second time. The Android shell SHALL give the page the system font scale as `opentodoShell.textScale` and SHALL keep its web view's own text zoom on each page until that page calls `textScaleApplied`, then set it to 100 %, so a web app that predates this keeps the system text size; a change of the font scale SHALL reach the page when the app is next shown. The iOS shell SHALL leave Dynamic Type to WebKit, whose system body font follows it, and the page SHALL read it from there. An older shell without `textScale` SHALL leave the page at the browser's text size.

#### Scenario: Android at a large font scale
- **WHEN** the Android system font scale is 150 % and the app's text size is Default
- **THEN** the page receives `textScale` 1.5 and lays out at 150 % with its rows reflowed, and text is not enlarged a second time by the web view

#### Scenario: A browser tab
- **WHEN** the web app runs outside a shell
- **THEN** there is no system scale and Default is the browser's own text size

### Requirement: Urgent reminders ring as alarms on iPhone
The web app SHALL mark each urgent reminder it hands the shell (`urgent: true`, absent otherwise). On iOS 26 and later the iPhone app SHALL schedule an urgent reminder whose firing time is still ahead as a system alarm (AlarmKit) instead of a notification: it SHALL ring at the firing time with the handed-over title or the generic text, offer **Stop** and **Snooze 10 min**, and Snooze SHALL open the app on the reminder's snooze address so the web app moves the reminder through its own operation. Stop SHALL only silence the alarm. The app SHALL ask for the alarm permission only while it is visible and only when it is handed an urgent reminder, never at launch, from a background run or again after the user answered. An urgent reminder SHALL be an ordinary notification when the phone runs an earlier iOS, when alarms are not allowed or not asked yet in a background run, when the app was built without AlarmKit, or when it is handed over at its firing time. Alarms SHALL follow the schedule: a reminder that is no longer urgent, moved, dismissed, completed or deleted SHALL have its alarm cancelled or moved at the next hand-over, and notifications refused or turned off in the app, sign-out and a locked encrypted account SHALL cancel every alarm still ahead. A hand-over SHALL NOT cancel an alarm that is ringing, nor one whose time has passed and that the system still holds: it rings until the user stops or snoozes it. A changed server SHALL cancel every alarm. Nothing here changes task data or needs the network.

#### Scenario: An urgent reminder with the phone locked
- **WHEN** an urgent reminder is due at 07:00, the phone runs iOS 26, alarms are allowed and the app is closed
- **THEN** the phone rings at 07:00 with the task's title until the user taps Stop or Snooze 10 min

#### Scenario: Snooze from the alarm
- **WHEN** the user taps Snooze 10 min on the alarm
- **THEN** the app opens, the reminder's firing time moves by ten minutes as one reminder operation that reaches every device, and the alarm rings again ten minutes later

#### Scenario: First urgent reminder
- **WHEN** the user marks a reminder urgent for the first time in the visible iPhone app
- **THEN** iOS asks to allow alarms; after Allow the reminder is an alarm, after Don't Allow it stays a notification and the app does not ask again

#### Scenario: Older iOS
- **WHEN** the phone runs iOS 18 and a reminder is urgent
- **THEN** it arrives as an ordinary notification, with Done, Snooze 10 min and Dismiss

#### Scenario: No longer urgent
- **WHEN** the user clears Urgent on a reminder that the phone has armed as an alarm and the app hands the schedule over
- **THEN** the alarm is cancelled and the reminder is scheduled as a notification at the same time

#### Scenario: The hand-over after the alarm's time
- **WHEN** an urgent reminder's alarm is ringing and the app hands the schedule over again, which no longer lists the reminder
- **THEN** the alarm keeps ringing until the user taps Stop or Snooze 10 min

#### Scenario: Sign-out
- **WHEN** the user signs out on the iPhone with an alarm armed for later
- **THEN** the alarm is cancelled and nothing rings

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

### Requirement: Completing a task from the iPhone Today widget
On iOS 17 and later, when the web app's publication says it can complete tasks and the account is not locked, each row of the iPhone app's Today widget SHALL have a completion circle, read aloud as "Complete" and the task's title. A tap SHALL hide the task from the widget at once and lower the header's counts by the tasks hidden, and SHALL have the web app complete it through its own operations, in a background run of the app, exactly as completing it in the app does (a repeating task moves to its next occurrence), using the same completion addresses as the Android app. The shell SHALL never write task data itself. The tick SHALL be kept on the device and the app SHALL hand it to the web app at once, in a run of the app in the background that iOS starts for the widget's button; the run SHALL also publish the widget data again. When that run cannot happen or does not apply the tick, the tick SHALL go to the web app the next time the app runs: when it is opened, or at its background refresh. Offline, the completion SHALL be stored on the device as an operation and synced with the next sync; it converges with edits on other devices through the op log like any other completion. A task hidden this way SHALL stay hidden while its tick waits for the app, and SHALL reappear if no publication confirms the completion within 30 minutes of the run that applied it. Below iOS 17, with a web app whose publication does not say it can complete tasks, and while the account is locked, the rows SHALL have no circle and the widget SHALL work as before. The widget SHALL never make a request of its own.

#### Scenario: Complete a task from the iPhone widget
- **WHEN** the user taps the circle of "Call the plumber" in the iPhone Today widget
- **THEN** the row disappears and the count drops by one at once, and within seconds, without the app being opened, the web app completes the task in a background run, so the laptop shows it completed after its next sync

#### Scenario: Complete offline on the iPhone
- **WHEN** the phone has no network, the user taps a task's circle and later opens the app
- **THEN** the completion is stored on the phone as an operation and reaches the server with the next sync, and the widget does not list the task in the meantime

#### Scenario: Complete an occurrence of a repeating task
- **WHEN** the user taps the circle of a task that repeats every week, due today
- **THEN** the task moves to its next occurrence once, even if another device already completed today's occurrence

#### Scenario: A tick the app has not applied yet
- **WHEN** the phone is offline, the user taps a task's circle and does not open the app for two hours
- **THEN** the widget keeps the task hidden, and the app completes it when it next runs

#### Scenario: Locked account or an older web app
- **WHEN** the device's encrypted account is locked, or the web app's publication does not say it can complete tasks
- **THEN** the iPhone Today widget lists what it can without completion circles

#### Scenario: iOS 16
- **WHEN** the app runs on iOS 16
- **THEN** the Today widget's rows have no circle and a tap opens the task, as before

#### Scenario: The widget catches up
- **WHEN** a task was added on the laptop and the user ticks another task on the iPhone widget
- **THEN** after the run that applies the tick, the widget also lists the task added on the laptop

### Requirement: Inbox widget
The Android app and the iOS app SHALL each offer an **Inbox** home-screen widget beside the Today widget, listing the tasks the app's Inbox lists (open tasks of the current workspace without a project or a schedule whose parents are not placed either, without kept subtasks), in the Inbox's order as its Display options choose it, each subtask after its parent (ordered by urgency, the score leaves out a running timer, which the widget learns of only with the next publication), with each task's title and priority flag; a header with the count and the time of the last update. On Android the list SHALL scroll, up to the 50 the web app publishes, with a button that opens quick add and a last line naming how many more tasks the app has; on iPhone the widget SHALL show the first tasks that fit. A tap on a task SHALL open it in the app, and a tap on the header (on iPhone, anywhere outside a task) SHALL open the Inbox. When the publication says the web app can complete tasks, each row SHALL have a completion circle that completes the task as the Today widget's does: hidden at once, completed by the web app through its own operations in a background run (on iPhone, the next time the app runs: when it is opened or at its background refresh), stored on the device as an operation and synced with the next sync when offline, converging through the op log like any other completion, and shown again if no publication confirms it within 30 minutes (on iPhone, of the run that applied it). Below iOS 17 the rows SHALL have no circle. The widget SHALL read only data the web app published through the bridge with the Today list, stored in the app's private storage (on iOS, the app group the widget shares with the app), SHALL follow the theme in light and dark, and SHALL never make a request of its own. While an encrypted account is locked, the web app SHALL publish the Inbox's count alone, and the widget SHALL show that count without titles or circles. A publication from a web app that publishes no Inbox SHALL leave the widget asking the person to open the app.

#### Scenario: Undated tasks on the home screen
- **WHEN** the Inbox holds "Ask Sam about the bike" and "Idea for the garden" with its subtask "Sketch it", none with a date or a project
- **THEN** the Inbox widget lists the three in the Inbox's order, "Sketch it" right after "Idea for the garden", and its header shows 3

#### Scenario: The current workspace's Inbox
- **WHEN** the person switches from the Personal workspace to Work
- **THEN** the next publication lists Work's Inbox in the widget, not Personal's, and the header shows Work's count

#### Scenario: The Inbox's order
- **WHEN** the person orders the Inbox by title, descending, in its Display options
- **THEN** the next publication lists the widget's tasks in that order, each subtask still after its parent

#### Scenario: Placed tasks stay out
- **WHEN** a task in the Inbox gets a due date or is moved to a project
- **THEN** the Inbox widget no longer lists it after the next publication

#### Scenario: Complete from the Inbox widget
- **WHEN** the user taps the circle of "Ask Sam about the bike" in the Inbox widget
- **THEN** the row disappears and the count drops at once, and the web app completes the task in a background run, so the laptop shows it completed after the next sync

#### Scenario: Complete offline from the Inbox widget
- **WHEN** the phone has no network and the user taps a row's circle in the Inbox widget
- **THEN** the completion is stored on the phone as an operation and reaches the server with the next sync, and the widget does not list the task in the meantime

#### Scenario: Open the Inbox
- **WHEN** the user taps the Inbox widget's header
- **THEN** the app opens on the Inbox

#### Scenario: Locked encrypted account
- **WHEN** the device is locked
- **THEN** the Inbox widget shows the number of Inbox tasks without titles or circles

#### Scenario: An older server
- **WHEN** the web app's publication carries no Inbox
- **THEN** the Inbox widget asks the person to open OpenTodo once

### Requirement: Widget rows like the app's
The Android app's Today, Upcoming and Inbox widgets and the iOS app's Today and Inbox widgets SHALL draw each task as the app's compact row does: a circle in the colour of the task's priority as the app draws it (P1 to P3 in the app's priority colours, P1 and P2 filled, P4 neutral), the title on one line, and the task's details in a muted line (on iPhone at the end of the row's line): the time where the widget shows it, the task's deadline in the words the app's rows use (a countdown such as "3d", Today or "2d over" from the app's day, or the date when the account shows deadlines as dates), in the overdue colour once the deadline has come, has passed or falls before the task's date and muted otherwise (two tones, simpler than the app's), and the number of its subtasks completed of all. On Android the project and an overdue task's date SHALL stay on that line. The details SHALL be published by the web app with the rows, only while the account is readable, and read from the last publication only, so they follow the app's data offline and converge with it once it syncs; the widget SHALL make no request of its own. The deadline's countdown SHALL follow the app's day at the start of the next day without waiting for a publication. Each row's accessible name SHALL say its priority, whether it is overdue and its deadline in words, not by colour alone, and the circle and the details SHALL keep their contrast in light and dark. Android rows SHALL be at most 40 dp high with a one-line title, the whole row opening the task and the circle completing it. A shell that does not read the details SHALL draw the rows as before, and a publication without them SHALL draw rows without details.

#### Scenario: A task like in the app
- **WHEN** the Today list holds the P1 task "Send the invoice" with a deadline in 3 days and 1 of its 3 subtasks completed
- **THEN** the Today widget draws it with a filled circle in the P1 colour, the title, "3d" and "1/3", and a screen reader reads "Send the invoice, Priority 1, Deadline", the date, "3d, 1 of 3 subtasks completed"

#### Scenario: A deadline that has passed
- **WHEN** a task's deadline was two days ago
- **THEN** its row shows "2d over" in the overdue colour

#### Scenario: The next day without opening the app
- **WHEN** the app's day starts and the app has not published since the evening before
- **THEN** a deadline that read "1d" reads Today

#### Scenario: Deadlines as dates
- **WHEN** the account shows deadlines as dates
- **THEN** the rows show the deadline's date in the countdown's place, and the accessible name still says the countdown

#### Scenario: More tasks fit
- **WHEN** a 4x2 Today widget on Android lists one-line tasks
- **THEN** each row is at most 40 dp high, so the widget shows more rows than with 48 dp rows

#### Scenario: Locked encrypted account
- **WHEN** the device is locked
- **THEN** no deadline or subtask count is published, and the widgets show counts only

#### Scenario: An older web app
- **WHEN** the publication carries no details
- **THEN** each row shows its priority circle, title and the details it had before, without a deadline or subtasks

### Requirement: Feel changes are checked on devices
Every change that alters how the shells or the web app feel on a phone or tablet (motion, gestures, presses, haptics, the keyboard, tablet layouts) SHALL add rows to the device check list in `mobile/AUDIT.md` and SHALL NOT be archived until those rows have passed on at least one iPhone and one Android phone, and on an iPad for a tablet change. A row that cannot be run SHALL be recorded as not run, with the reason. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: A step without a device check
- **WHEN** a feel change has ticked every task but its device check rows have not been run
- **THEN** it stays open, and its tasks name the rows still to run

### Requirement: The theme and the typeface for native code
Over bridge version 2 the web app SHALL send the shell the resolved colour roles of the account's current theme for both the light and the dark side, its corner scale, density and typeface, when the channel opens and whenever any of these change. The Android and iOS apps SHALL bundle the web app's typeface so native and web screens use the same letters. A shell SHALL ignore a role it does not know and SHALL fall back to the nearest known role for one it misses. Nothing is sent outside the app, and no data is added.

#### Scenario: Theme changed in Settings
- **WHEN** the person chooses Nord in Settings on the phone
- **THEN** the shell receives the new roles in the same second, and the native surfaces redraw in Nord without a restart

#### Scenario: An older shell
- **WHEN** the web app adds a colour role that the shell's contract version does not know
- **THEN** the role is not sent to that shell, and the shell draws with the roles it knows

### Requirement: Hosted pages and navigation messages
A shell that draws a native frame SHALL list the capability `frame` and SHALL tell the web app over bridge version 2 that it draws the tab bar and Back, with the space its bar takes at the bottom. The web app, hosted this way, SHALL report every route change with the page's title, its depth (0 for a destination of the tab bar or the menu, more for deeper pages), how it was reached (a new page, a step back or a replacement), whether it can go back and whether the page has drawn, and what the tab bar shows: the bar at all, minimised by the page's scroll, the add button, and, to a shell that knows them, the bar's places (each an id, an icon from a fixed set and a name) and the place whose screen is open. The shell SHALL be able to ask the web app to open a route, go back, act on a tap or hold of a tab or of any place the bar holds, open the menu drawer and open quick add. Only the shell decides where Back goes. The web app SHALL NOT change its history on its own while hosted, except by following a link the person tapped, which it reports. Titles follow the encrypted-account rule. These messages carry no task data and add no synced data.

#### Scenario: A link inside a page
- **WHEN** the person taps a project's name inside a hosted task page
- **THEN** the web app opens the project and reports it as a new page, and the shell pushes a screen for it

#### Scenario: Back from the shell
- **WHEN** the shell asks the web app to go back from a task opened from Upcoming
- **THEN** the web app shows Upcoming and reports it as a step back with depth 0

#### Scenario: Locked account
- **WHEN** an encrypted account, locked or not, has a task page open
- **THEN** the report carries no title, so the task's title never reaches the shell

#### Scenario: An older shell
- **WHEN** the person chose Calendar as a place and opens an app whose shell predates the bar's places
- **THEN** the shell gets no places and keeps drawing Inbox, Today, Upcoming and Projects, which work as before

### Requirement: The shell keeps the last screen for a quick start
A shell with the native frame SHALL keep an image of the last root screen and the last tab counts on the device, and SHALL draw them on an ordinary cold start until the web app reports that its page has drawn. On Android a direct launch into a task or habit SHALL start that destination without first restoring an unrelated list. For an encrypted account, the shell SHALL NOT keep or show such an image while the account is locked, and SHALL delete it on sign-out, server change and lock. The image never leaves the device and is never synced.

#### Scenario: Cold start
- **WHEN** the person opens the app after it was closed, with Native screens on
- **THEN** the tab bar and the last Today appear at once, and the live page replaces them without a jump once it has drawn

#### Scenario: Locked account
- **WHEN** the app starts with the encrypted account locked
- **THEN** no image of the last screen is shown, and the unlock screen appears

#### Scenario: Direct launch on Android
- **WHEN** someone taps a widget detail or a reminder with the app closed and the last list saved
- **THEN** Android starts opening the requested detail without first drawing the previous list

### Requirement: Opening a habit from an Android task link

For a visible Android phone opening a task link, once local account and unlock checks permit access, the web app SHALL prepare the appropriate detail screen from the local task. A habit series shown as a habit SHALL open without waiting for the ordinary task editor. The existing route, permissions and feature settings still decide which page is shown. This SHALL work offline with cached code, make no data writes and leave convergence unchanged.

#### Scenario: A task link names a habit series
- **WHEN** a widget or reminder opens a task link to a cached habit series with Habits on
- **THEN** the phone prepares the habit page while opening the local copy, without loading the task editor first

#### Scenario: A regular task or an occurrence
- **WHEN** a task link opens a regular task or one occurrence record
- **THEN** the phone prepares the task editor and does not wait for a habit page

#### Scenario: The account is locked
- **WHEN** the local account is locked, restricted or owned by another user
- **THEN** preparing the phone screen does not read the linked task or reveal its contents

### Requirement: Today view and task intents over the bridge
Over bridge version 2 the web app SHALL provide a `today` view that lists exactly what the phone Today lists, each row with the facts (the phone row's details, each with its tone), priority, actions and accessible name the phone row has, the tiles, the cards and the menu, computed from the device's local data. It SHALL accept the task intents complete, reopen, reschedule (one task or a group, to the phone's choices or a date), clear the date, set priority, delete, reorder within a section where the phone allows it, open a web sheet over the surface (the date sheet, selection) and undo, and SHALL apply each through the same operations as the phone's action, with its undo entry and message. A task that no longer exists SHALL be refused with `not-found`. While an encrypted account is locked, the view SHALL carry its title only (the `counts` view carries the counts) and intents SHALL be refused with `locked`. Offline, intents are stored as operations and synced with the next sync, converging through the op log.

#### Scenario: Same content
- **WHEN** the seeded test day is open in the web Today and the `today` view is computed at the same moment
- **THEN** both list the same tasks in the same groups and order, with the same details

#### Scenario: Deleted elsewhere
- **WHEN** the shell sends complete for a task another device deleted and the phone synced
- **THEN** the answer is `not-found`, and the next view no longer lists the task

#### Scenario: Locked
- **WHEN** the account is locked and the shell sends complete
- **THEN** the answer is `locked`, and nothing changes

### Requirement: Android debug builds install side by side with the release app
The Android `debug` build type SHALL use the `.debug` application ID suffix (`app.opentodo.debug`) and a distinct launcher label (`OpenTodo Debug`) so contributors can install and test debug builds alongside the signed `app.opentodo` release app without affecting offline data or sync state of the release app.

#### Scenario: Installing a debug APK on a phone with the release app
- **WHEN** a contributor installs the `debug` APK on a device that already has `app.opentodo` installed
- **THEN** Android installs `app.opentodo.debug` alongside `app.opentodo` with its own isolated storage and launcher icon, leaving the release app's offline tasks and sync state untouched

#### Scenario: Release APK remains unchanged
- **WHEN** the `release` APK is built
- **THEN** its application ID remains `app.opentodo`, with `vcsInfo.include = false` and no debug overrides bundled

### Requirement: List view over the bridge
Over bridge version 2 the web app SHALL provide a `list` view for a list's route (Inbox, Upcoming, a project, a label) that lists exactly what the phone list for that route lists, in the same shape as the `today` view: each row with the phone row's facts, priority, actions and accessible name, the sections with their headings, counts (also in words, for a screen reader) and folds, the cards for the parts that stay web, the menu, and for Upcoming the week of days with their counts and each day's events. The page's `navigated` event SHALL say whether its route is a list the view draws, SHALL not be sent for the root while the launch's start view still opens, and a route it does not draw SHALL give the title alone. The `task` intent SHALL also fold and unfold a section, storing the fold where the web list stores it, and SHALL open the web project picker for one task. Locked accounts, deleted tasks and offline changes follow the `today` view's rules.

#### Scenario: Same content
- **WHEN** a project with two sections, one folded, is open in the web list and its `list` view is computed at the same moment
- **THEN** both list the same tasks in the same sections and order, with the same details, and the folded section is folded in both

#### Scenario: A fold the web list keeps
- **WHEN** the person folds a project's section in the native list, then turns Native screens off and opens the project
- **THEN** the web list shows the section folded, as a fold made in the web list on that device would be

#### Scenario: A board
- **WHEN** the person switches a project from List to Board while its native list is shown
- **THEN** the page reports the route is not a native list, and the web board shows

### Requirement: Quick add over the bridge
Over bridge version 2 the web app SHALL provide a `quick-add` view, asked as a one-shot query with the line (text, caret, the list's route, dismissed spans). It SHALL answer from the web sheet's own parse with:
- the recognised spans;
- the chips with their words;
- the unmatched tokens;
- the dashed date chips;
- the tools' options, each with what it puts in the line: a token, or the line with its new date words;
- whether parsing is on.

A `quick-add` intent SHALL add the line, or several pasted lines, as the web sheet adds them: the same parse, the same list defaults, created through the app's operations, answered with Undo. The `chrome` event SHALL say whether the add button adds a task. A locked account SHALL answer the view as locked.

#### Scenario: Same chips
- **WHEN** the native sheet asks the view for "Call Sam tomorrow 9 p1 #Home"
- **THEN** the answer's chips and spans are those the web sheet shows for the same line at the same moment

#### Scenario: Same task, offline
- **WHEN** the phone is offline and the person sends "Call Sam tomorrow 9 p1 #Home" from the native sheet over the Inbox
- **THEN** the task is created locally with that title, date, time, priority and project, Undo is offered, and the laptop shows it after the next sync

#### Scenario: A dismissed chip
- **WHEN** the person dismisses the date chip of "Read Friday's notes" and sends
- **THEN** the task's title is "Read Friday's notes" and it has no date

### Requirement: The list view's header, folds and sections
Over bridge version 2, the `list` view SHALL carry:
- the header's primary button with its route (the Inbox's Process);
- a project's mark colour, and its header line as the subtitle;
- for a row with subtasks in a list that nests, its fold;
- for a section the person can add to, the name of its add button;
- in the menu: Display options, and a project's other layouts.

The task actions `fold-row` (a row's id and `open`) and `layout` (`board`, `timeline` or `calendar`) SHALL fold a row where the web list keeps its folds, and save a project's layout as the web menu does. An older web app SHALL answer them `invalid`.

#### Scenario: A row's fold
- **WHEN** the native list sends `fold-row` for a parent with `open` false
- **THEN** the next `list` view has the parent's fold closed and no rows for its subtasks

#### Scenario: Display options
- **WHEN** the person chooses Display options in a native list's menu
- **THEN** the web list's display panel opens over the native screen

### Requirement: Quick add colours, placeholders and sections
The `quick-add` view SHALL carry:
- each span's colour, the web chip's hue;
- the dashed Project and Label placeholders while the line has neither.

A line MAY carry a section. When it does, the `quick-add` intent SHALL add the task to that section, unless the line names another project.

#### Scenario: A section on the line
- **WHEN** the native sheet sends "Buy stamps" with the route of project "Home" and its section "Errands"
- **THEN** the task is in "Home", in "Errands"

#### Scenario: Another project wins
- **WHEN** the same line is "Buy stamps #Work"
- **THEN** the task is in "Work", with no section

### Requirement: Sidebar view over the bridge
Over bridge version 2 the web app SHALL provide a `sidebar` view that lists exactly what the web sidebar lists at the same moment: the primary destinations in the person's order with their counts (also in words, for a screen reader), the favourites, the projects with their folders, colours and progress, the labels and the filters, which entry is selected, and each group's fold. A fold made through the `task` intent's `fold` action SHALL be stored where the web sidebar stores it. The view's menu SHALL open the web pages where projects and labels are made and arranged, and Settings. For an end-to-end encrypted account that is locked, the view SHALL carry the destinations and their counts only. The view reads local data only, so it works offline and follows every change that sync brings in.

#### Scenario: Same content
- **WHEN** an account has two favourites, a folder of three projects and four labels, and the `sidebar` view is computed while the web sidebar shows
- **THEN** both list the same entries in the same order, with the same counts, colours and folds

#### Scenario: A locked account
- **WHEN** an encrypted account is locked on the device
- **THEN** the `sidebar` view carries the destinations and their counts, and no project, label or filter name

#### Scenario: A project added elsewhere
- **WHEN** a project is created on the laptop and the tablet syncs
- **THEN** the `sidebar` view lists it in its place without the app being reopened

### Requirement: A task in the detail pane
When the shell says that it draws the sidebar, the web app SHALL leave out its own sidebar, drawer and rail at every width, and SHALL bring them back when the shell stops drawing it. When the shell asks to open a route in place of the current one, the web app SHALL replace the current history entry instead of adding one. A task shown in a detail pane beside a native list is the web task page at the pane's width. Moving the task from the pane to the stack, or back, SHALL keep the page's state, because the page is not reloaded.

#### Scenario: Open, then another
- **WHEN** the person opens task A in the detail pane, then task B from the same list, then presses Back
- **THEN** B replaces A in the pane, and Back closes the pane and leaves the list where it was

#### Scenario: One sidebar
- **WHEN** a project shown as a board fills the room beside the native sidebar on a 1280 dp tablet
- **THEN** the board shows without the web sidebar or its rail

#### Scenario: Narrower window
- **WHEN** a task is open in the detail pane with its notes being edited, and the window narrows below 900 dp
- **THEN** the task is pushed over the list with the notes still open and unsaved text kept

### Requirement: Notes from the app icon and Siri
The Android and iOS apps SHALL offer "Voice note" among the app icon's quick actions, before "Change server", opening the notes page with the recording sheet up (`/notes?record=1`). The iOS app SHALL offer the App Shortcuts "New note", which opens a new note ready for writing (`/notes?new=1`), and "New voice note", which opens the recording sheet, each with a phrase that names the app and translations in every language the shell ships. These actions SHALL open the web app's addresses as the other quick actions do, reaching only the configured server's web app; the note is created by the web app, offline as usual, and recording starts only when the person taps record.

#### Scenario: Voice note from the icon
- **WHEN** a signed-in user long-presses the app icon and chooses "Voice note"
- **THEN** the app opens on the notes page with the recording sheet up, also when the app was not running

#### Scenario: New note through Siri
- **WHEN** the user says "New note in OpenTodo"
- **THEN** the app opens a new, empty note with the caret in it

#### Scenario: Before the first start
- **WHEN** the user chooses "Voice note" before any server is set
- **THEN** the first-run screen opens, and the notes page opens once the server is connected

### Requirement: App lock on Android
The Android shell SHALL offer an app lock, a setting of the phone that is off by default, stored only in the app's private storage, and never synced. The shell SHALL list the bridge capability `app-lock` only in the visible app on a phone that has a PIN, pattern or password. The web app SHALL then show an **App lock** switch in Settings → Account → Security. Turning it on SHALL first ask the system prompt and SHALL leave it off when the prompt fails or is cancelled. With the lock on, the shell SHALL cover the app's screen and show the system prompt (a fingerprint or face, or the phone's PIN, pattern or password) when the app process starts and when the app returns after one minute or more away, before any of the page is drawn. A cancelled prompt SHALL leave the cover with one button that asks again, and Back SHALL leave the app. If the phone no longer has a screen lock, the shell SHALL not lock. On Android 13 and later the shell SHALL keep the app's picture out of recent apps while the lock is on. Reminders, notifications and their actions, widgets and background runs SHALL work as before, and the lock SHALL encrypt nothing.

#### Scenario: Turned on
- **WHEN** the user turns on App lock and confirms with a fingerprint
- **THEN** the next time the app opens, it shows the fingerprint prompt before any task, and the PIN works as well

#### Scenario: A glance away
- **WHEN** the lock is on and the user switches to another app for twenty seconds and back
- **THEN** the app shows as it was, without a prompt

#### Scenario: Prompt cancelled
- **WHEN** the prompt is cancelled
- **THEN** the cover stays with **Unlock OpenTodo**, and nothing of the page shows until a prompt succeeds

#### Scenario: No screen lock
- **WHEN** the phone has no PIN, pattern or password
- **THEN** Settings shows no App lock switch, and a lock turned on before the screen lock was removed no longer locks

#### Scenario: Reminders while locked
- **WHEN** the lock is on and a reminder fires
- **THEN** the notification and its Done work as before, and opening the task asks for the fingerprint first

### Requirement: Withdrawn reminders close on Android
When the Android shell receives a withdrawal through UnifiedPush (OpenSpec `reminders`, a completed task withdraws its reminder notifications), it SHALL close every reminder notification it shows for the task or series the withdrawal names, time and location reminders alike, including an urgent reminder's alarm and its alarm screen, and SHALL show nothing. Other notifications SHALL stay. When it closed one, the shell SHALL refresh in the background so its schedule and widgets follow the completion.

A phone without UnifiedPush SHALL follow too: the Android shell SHALL list `withdraw-reminders`, in the visible app and in a background run, and SHALL close each time reminder's notification the web app names as completed ("Withdrawn reminders close on the iPhone") whose reminder fired at or before the moment handed over for it, with its alarm. A repeating task's next occurrence SHALL stay. While a time reminder that fired in the last 12 hours shows and the phone is not registered with UnifiedPush, the Android shell SHALL sync in the background every 15 minutes, also while the phone sleeps as far as Android allows, and SHALL stop once none shows. Offline, a completion made on the phone closes its notification at once and one made elsewhere closes it once the phone has synced; handing the same completions again closes nothing more.

#### Scenario: Completed on the computer
- **WHEN** a reminder for "Call the dentist" shows on the phone and the user completes the task on a computer
- **THEN** the phone's notification closes without a sound, and its Done can no longer complete the task again

#### Scenario: Urgent alarm ringing
- **WHEN** an urgent reminder rings on the phone and another member completes the shared task
- **THEN** the alarm stops and its alarm screen closes

#### Scenario: Nothing showing
- **WHEN** the phone that completed the task receives the withdrawal and shows no notification for it
- **THEN** nothing happens and no background run starts

#### Scenario: Completed in the app without UnifiedPush
- **WHEN** a reminder for "Call the dentist" shows on a phone without UnifiedPush and the user completes the task in the app, online or offline
- **THEN** the notification closes

#### Scenario: Completed elsewhere without UnifiedPush
- **WHEN** the same task is completed on a computer while the phone's app is closed
- **THEN** the notification closes at the phone's next background refresh, within about 15 minutes while Android lets the app run, or when the app is opened

#### Scenario: Completed before the reminder fires, without UnifiedPush
- **WHEN** a task is completed on a computer, its reminder then fires on a phone that has not synced since, and the phone syncs
- **THEN** the notification closes

#### Scenario: The next occurrence without UnifiedPush
- **WHEN** yesterday's occurrence of a daily task was completed and today's reminder shows
- **THEN** today's notification stays

### Requirement: Viewing images and PDFs on Android
In the Android shell, a file the web app saves whose type is an image other than SVG, or a PDF, SHALL open in the app on the phone that views that type instead of the save dialog. That app SHALL get read access to a copy of that one file in the app's cache and to nothing else, and nothing SHALL be written to Downloads or another shared folder. The shell SHALL delete the copy when the app is in front again, before it shows another file, and at app start. When no app on the phone views the type, the save dialog SHALL open as before. A file the server sends as `application/octet-stream`, and a file the user chose to Download, SHALL get the save dialog. For a file the web app holds on the device, it SHALL hand Download to a shell as `application/octet-stream`.

#### Scenario: A scanned PDF
- **WHEN** the user taps a PDF attached to a task in the Android app
- **THEN** the phone's PDF viewer shows it, and after the user comes back to OpenTodo no copy of it is left on the phone

#### Scenario: Keeping a photo
- **WHEN** the user taps the download button next to an attached photo
- **THEN** the save dialog opens and the photo is saved where the user chooses

#### Scenario: No viewer
- **WHEN** the phone has no app that views the attached image's type
- **THEN** the save dialog opens, as before

#### Scenario: An encrypted attachment
- **WHEN** the user opens an image attached to a task in an encrypted account
- **THEN** the app decrypts it on the phone and the viewer shows it, with the same clean-up

### Requirement: The Upcoming widget follows Upcoming's options
The Android Upcoming widget SHALL list what the app's Upcoming lists under the options the person chose for it in the app, computed by the web app and published with the widget's data, never decided by the shell:

- With **Start with Today** on, Today's tasks SHALL lead under a "Today" heading, overdue tasks first and blocked tasks last, in Today's chosen order, and SHALL be counted; with it off the widget SHALL start with Tomorrow.
- Each day from Tomorrow on SHALL be in the order chosen in Upcoming's Display options; Manual order SHALL be the day order Today and Upcoming share.
- Tasks assigned to someone else SHALL be listed when the account lists them in the personal lists, and left out otherwise.
- With **Show repeating occurrences** on, on that phone, the next dates of repeating tasks within 14 days SHALL follow each day's tasks, outside the count and without a completion circle; a tap on one SHALL open the repeating task.

The account's options are synced preferences, so the widget SHALL follow a change made on any device, once the phone has synced, and SHALL keep the last published list while offline. Show repeating occurrences is kept on the phone and SHALL apply to that phone's widget only. A change SHALL reach the widget with the next publication, without reopening the widget.

A shell that does not know projected dates SHALL complete nothing when one of them is ticked.

#### Scenario: Start with Today
- **WHEN** the person has turned on Start with Today in Upcoming, and has one task due today, one overdue and one due tomorrow
- **THEN** the Upcoming widget lists the overdue task and today's task under "Today", then tomorrow's task under "Tomorrow", and its count is three

#### Scenario: Show repeating occurrences
- **WHEN** Show repeating occurrences is on in Upcoming on this phone and "Water the plants" repeats every two days from tomorrow
- **THEN** the widget lists it under tomorrow with a completion circle, and under the following dates within 14 days without one, and the count includes it once

#### Scenario: A projected date is read-only
- **WHEN** the person taps a projected date of "Water the plants" in the widget
- **THEN** the app opens "Water the plants", and nothing is completed

#### Scenario: Display options order
- **WHEN** the person orders Upcoming by title in Display options on the laptop
- **THEN** after the phone syncs, each day in the widget lists its tasks by title

#### Scenario: Tasks of others
- **WHEN** the account lists tasks assigned to others in the personal lists and Ana's task is due tomorrow
- **THEN** the widget lists Ana's task under Tomorrow

#### Scenario: An older app
- **WHEN** an Android app that does not know projected dates draws the publication and the person ticks a projected date
- **THEN** no task is completed, and the row shows again once the tick expires

### Requirement: The Android app offers a client certificate installed on the phone
When the server, or a proxy in front of it, asks the Android app for a client certificate during the TLS handshake (mutual TLS), the app SHALL offer the certificate chosen for that host and port on this phone. With none chosen, a screen of the app SHALL open Android's certificate picker, which lists the certificates installed in Android's credential store, and SHALL remember the one chosen, keeping only its name; the key SHALL stay in Android's store and SHALL never be sent anywhere by the app. A background run SHALL never open the picker and SHALL offer the chosen certificate only.

The certificate SHALL be offered to every request of the app to that server: its pages, the offline copy, downloads, the sign-in question and the background runs. A certificate removed in Android's settings SHALL no longer be offered, and the next request SHALL ask again.

When no certificate is chosen or the server refuses the one offered, the first-run screen SHALL say that the server asks for a client certificate, or that it did not accept the one offered (which is then forgotten), and SHALL offer to choose one; the app's error screen SHALL say the server asks for a client certificate instead of "offline", and trying again SHALL open the picker again.

**Change server** SHALL forget every chosen certificate, and its dialog SHALL offer **Forget certificate** while one is chosen for the current server. Signing out SHALL keep the choice. A server that asks for a certificate but lets the connection through without one SHALL work as before. Nothing here touches task data, so it has no offline or convergence behaviour of its own.

#### Scenario: First connection to a server behind mutual TLS
- **WHEN** the user enters the address of a server behind a proxy that requires a client certificate, and has installed theirs in Android's settings
- **THEN** Android's certificate picker opens, and after choosing the certificate the app connects

#### Scenario: The choice is remembered
- **WHEN** the app is opened again later, or a widget's tick runs in the background
- **THEN** the chosen certificate is offered without asking

#### Scenario: The picker is cancelled
- **WHEN** the user cancels the picker on the first-run screen
- **THEN** the screen says the server asks for a client certificate and offers Choose certificate

#### Scenario: The server refuses the certificate
- **WHEN** the certificate offered is not accepted by the server during the first-run check
- **THEN** the screen says the server did not accept it, the choice is forgotten, and Choose certificate opens the picker

#### Scenario: Forget certificate
- **WHEN** the user chooses Change server, then Forget certificate
- **THEN** the server's data stays, and the next request of the server opens the picker again

#### Scenario: A server that only asks
- **WHEN** the proxy asks for a client certificate but accepts a connection without one, and none is chosen
- **THEN** the app connects as before

### Requirement: A photo from the camera on Android
When the page opens a file input that names no types, or names an image type or an image file extension, the Android shell SHALL open a chooser that offers the phone's camera app beside the apps that pick files, and SHALL hand the page the photo the camera app took as the picked file. The shell SHALL NOT declare or ask for the camera permission: the camera app SHALL write the photo to a file in the app's cache that it is given access to for that one photo. The shell SHALL delete that file when no photo was taken, and every such file at the next app start. A file input that names only other types SHALL open the file picker alone, as before. On a phone without a camera app the chooser SHALL offer the file pickers alone. The photo touches no task data until the page adds it, so it has no offline or convergence behaviour of its own.

#### Scenario: A photo attached to a task
- **WHEN** the user chooses **Attach → Choose files…** on a task in the Android app, picks the camera and takes a photo
- **THEN** the photo is added to the task as if it had been picked, and Android asked for no camera permission

#### Scenario: The camera closed without a photo
- **WHEN** the user picks the camera and backs out of it without taking a photo
- **THEN** nothing is added and no file is left in the app's cache

#### Scenario: An import
- **WHEN** the user chooses a file to import
- **THEN** Android's file picker opens without the camera, as before

### Requirement: Withdrawn reminders close on the iPhone
The web app SHALL hand a shell that lists `withdraw-reminders` the reminders of tasks completed in the last 7 days, newest completion first, with every hand-over of the schedule, in the visible app and in a background refresh. Each SHALL carry the latest moment whose firings are over: now for a completed task, also when its reminder fired after the completion on a phone that had not synced; for a repeating task the completion of its occurrence, or later up to the firing its reminder now stands on. The iPhone shell SHALL remove each delivered reminder notification of those reminders that was shown at or before that moment, and SHALL stop an urgent reminder's alarm that rings for one. A repeating task's next occurrence and every other notification SHALL stay. Nothing SHALL be sent through the push relay, which stays content-free. Offline, the withdrawal follows the completion once the iPhone's web app has synced it; handing the same withdrawals again removes nothing more.

#### Scenario: Completed on the computer
- **WHEN** a reminder for "Call the dentist" shows on the iPhone and the user completes the task on a computer
- **THEN** the iPhone's notification is gone once the app has synced, in front or at its next background refresh, and its Done can no longer complete the task again

#### Scenario: A repeating task
- **WHEN** the user completes today's occurrence of a daily task on a computer and tomorrow's reminder later shows on the iPhone
- **THEN** today's notification is removed and tomorrow's stays

#### Scenario: Urgent alarm ringing
- **WHEN** an urgent reminder rings as an alarm on the iPhone and another member completes the shared task
- **THEN** the alarm stops once the app has synced the completion

#### Scenario: A shell without the capability
- **WHEN** the web app runs in a browser or in an app version that does not list the capability
- **THEN** it hands over no withdrawals

### Requirement: The Today widget's ring
The iPhone's Today widget SHALL come in small, medium and large sizes, and the Android Today widget SHALL show the same ring. The ring SHALL show the tasks done today out of those done today and those still open today, from the counts the web app published. The small size SHALL show the ring with the number of open tasks and the next task under it; the medium size SHALL show the ring with done of all, the next task with its time and the minutes left to it, and a Done button; the large size SHALL show the ring with the share done, today's rows with their completion circles, and Add task, which opens quick add. The next task SHALL be the first open task of today with a time not yet past, or else the first open task. Done SHALL complete the next task exactly as the row's circle does, and SHALL not be drawn where the publication does not allow completing. On Android the Today widget's header SHALL show the ring with the open count inside and "n of m done" under the title, above its list. Without the done count from the web app, the widget SHALL show the open count without a ring. While the account is locked the widget SHALL show the counts and the ring only, without titles or Done. Offline, a Done tap is stored as an operation like any completion and converges through the op log.

#### Scenario: The medium widget
- **WHEN** one of seven tasks for today is done and "Send the invoice" is due at 11:00 while it is 10:41
- **THEN** the medium widget shows the ring at 1/7, "Send the invoice", "11:00", "in 19 min" and a Done button

#### Scenario: Done from the widget
- **WHEN** the person taps Done on the medium widget
- **THEN** the task disappears from the widget at once, the ring grows, and the web app completes it in a background run

#### Scenario: An older web app
- **WHEN** the publication has no done count
- **THEN** the widget shows the open count without a ring

#### Scenario: Locked
- **WHEN** the encrypted account is locked
- **THEN** the widget shows the ring and the counts, and no title and no Done

### Requirement: Lock Screen widgets on the iPhone
The iPhone app SHALL offer Lock Screen widgets that draw today as a dial: a circular one with a 12-hour face, a dot for each of today's open tasks with a time (larger and filled for the next one, filled and muted once ticked on the widget) and the hands at the current time; a rectangular one with the minutes to the next task, its title and a line of the day with the same dots and a mark at the current time; and an inline one with the minutes and the next task's title. The minutes SHALL keep counting between publications. They SHALL read only the web app's publication and make no request. While the account is locked they SHALL show today's count without any title.

#### Scenario: The dial on the Lock Screen
- **WHEN** today has open tasks at 09:30, 11:00 and 15:00 and it is 10:41
- **THEN** the circular widget shows three dots, the 11:00 one larger and filled, and the hands at 10:41

#### Scenario: No task with a time
- **WHEN** no open task of today has a time
- **THEN** the dial shows only the hands, and the rectangular widget names the first open task without minutes

### Requirement: Saved views in the Project widget

The web app SHALL publish the saved list views, not dashboards, in the sidebar’s order, each with its open tasks in the view’s own order and the same rows as a project, and only ids and counts while an encrypted account is locked. The Android Project widget’s picker SHALL list them under a **Views** heading after the projects, the iPhone Project widget’s settings SHALL list them after the projects, and a widget showing a view SHALL open `/views/<id>`. Each of a view's rows SHALL carry the name of the task's project, none without one, and the Android Project widget SHALL show it on the row's detail line and say it, as the Today widget does. The publisher SHALL resolve workspace names and inherited task workspaces for the saved view filter, including a view chosen to appear on Today.

#### Scenario: Picking a saved view

- **WHEN** someone has a saved view “Picked today” and picks it for a Project widget
- **THEN** the widget shows the view’s name and its open tasks, and tapping it opens the view

#### Scenario: Dashboards are left out

- **WHEN** a saved view is a dashboard
- **THEN** the picker does not list it

#### Scenario: A view's rows name their project

- **WHEN** a Project widget on Android shows a saved view with "Buy paint" in Home and "Call the bank" in no project
- **THEN** "Buy paint" shows "Home" under its title and "Call the bank" shows no project

#### Scenario: A workspace filter matches inherited and direct membership

- **WHEN** a saved list names Home and Work and a matching task belongs to Work through its project or parent
- **THEN** the Project widget includes it even when the app is in another workspace, and excludes tasks in other workspaces

### Requirement: Workspace choices for Today and Inbox in the Android Project widget

When the web app supplies workspace lists, the Android Project widget SHALL offer Today and Inbox alongside its project and saved view choices. Each instance SHALL keep its own choice of one or more workspace ids or All workspaces. The latter SHALL follow the workspaces included in All workspaces. The web app SHALL decide membership by the same rules as its built-in lists. Within each workspace rows SHALL follow the published order. A task SHALL open and complete through the existing widget actions. Missing choices SHALL NOT expand to other workspaces. Locked publications SHALL contain no workspace names or task rows. Signing out SHALL forget the choices.

#### Scenario: Returning to another widget after completing a task

- **WHEN** a completion hides a task shared by two Project widgets and the launcher reconnects the second one
- **THEN** the second widget's rows and count reflect the same pending completion, including after an older publication still lists the task in its workspace
- **AND** a locked publication leaves neither widget showing a cached row

#### Scenario: Loading and showing dates

- **WHEN** a scoped Today list has open tasks
- **THEN** the widget does not claim it is empty while rows load
- **AND** only a task marked overdue by the web engine gets the overdue date and announcement

#### Scenario: Two widgets stay independent

- **WHEN** a Today widget selects Home and Work, an Inbox widget selects Home, and the app switches to School
- **THEN** Today keeps the Home and Work tasks for today and Inbox keeps only unplaced Home tasks, excluding scheduled tasks and children of a placed task

#### Scenario: The counted workspaces change

- **WHEN** a Project widget shows Today for All workspaces and Work is excluded from All workspaces
- **THEN** the next publication removes Work from that widget without changing a widget explicitly set to Work

#### Scenario: A choice disappears

- **WHEN** the only workspace a widget selected disappears or its account is locked
- **THEN** the widget shows no rows from any workspace

#### Scenario: Older installations

- **WHEN** a publication has no workspace lists
- **THEN** the existing Project widget still offers its projects and saved views and keeps the configured choice

### Requirement: Project widget on the iPhone

On iOS 17 and later the app SHALL offer a Project widget in the medium and large sizes that shows the open tasks of one published project or saved view, in the published order, with the Today widget’s completion circles and row links. Its settings SHALL offer the published projects, then the saved views, and none while the account is locked; each widget SHALL keep its own choice. A tap outside a task SHALL open the project or the view; a choice the publication no longer lists SHALL say so.

#### Scenario: Picking a project

- **WHEN** someone adds the Project widget and picks “Garden” in its settings
- **THEN** it shows Garden’s open tasks and count, and a tap on its header opens Garden

#### Scenario: Locked account

- **WHEN** an encrypted account is locked
- **THEN** the settings offer nothing and the widget shows the count only

### Requirement: A widget's task returns to the widget's list
A tap on a task in a home-screen or lock-screen widget SHALL open the task's page over the list the widget shows: Today, Upcoming, the Inbox, or the project or saved view chosen for it. Back on that page SHALL return to that list. It works offline and changes no data.

#### Scenario: From the Today widget
- **WHEN** the person taps a task of the project "Home" in the Today widget and then Back
- **THEN** the app shows Today

#### Scenario: From a Project widget showing a saved view
- **WHEN** the person taps a task in a Project widget that shows the view "Calls" and then Back
- **THEN** the app shows the view "Calls"

### Requirement: Android opens a detail in the running app
When the configured server's unlocked page is ready, Android SHALL open an ordinary habit or task from a widget or reminder in that page without reloading it. A task link naming a list SHALL retain that list as its Back destination. A cold launch or a page without navigation support SHALL still open the original link. Commands and sign-in SHALL keep their existing handling. Opening a link works with the same local copy offline and creates no operation or change to convergence.

#### Scenario: Another habit
- **WHEN** a person opens a habit widget link with a ready app in the background
- **THEN** the requested habit opens without restarting the web app

#### Scenario: Back from a task
- **WHEN** the person opens a Today widget task from a different page and goes Back
- **THEN** Today appears

#### Scenario: A page cannot handle the tap
- **WHEN** the app has no ready page for the configured server or the page does not support navigation
- **THEN** the original launch URL opens through the normal loading path

#### Scenario: A later tap wins
- **WHEN** a second link arrives before a response to the first
- **THEN** a late answer from the first cannot replace the second destination

#### Scenario: Protected and command links
- **WHEN** a link carries an action or the app is locked or signed out
- **THEN** the link gets no shortcut around authorization, unlocking or sign-in

### Requirement: A widget's header after its sheet closes

When a widget's own sheet (the Android Project widget's picker or a widget's appearance sheet) changed a choice, the Android app SHALL draw the widgets again once the sheet has closed, so that the header shows the new project, view or appearance on home screens that put back the earlier header when the sheet closes.

#### Scenario: Picking another project

- **WHEN** someone taps the Project widget's title, picks "Garden" in place of "Work", and the sheet closes
- **THEN** the widget's title reads "Garden" and its list shows Garden's tasks

### Requirement: Configurable task swipe actions
The web app SHALL store swipe settings on this device and let users configure 0 to 3 left-swipe actions and 0 to 3 right-swipe actions on task rows (`Complete`, `Schedule`, `Today`, `Tomorrow`, `Next week`, `Edit title`, `Priority`, `Move to project`, `Labels`, `Duplicate`, `Delete`).

#### Scenario: Configuring single or multiple actions per swipe side
- **WHEN** the user opens Swipe actions from in-app Settings and picks actions for Swipe right and Swipe left
- **THEN** swiping a task row in the configured direction displays the chosen action(s) immediately without restarting the app
- **AND** when multiple actions are configured on a side, a short swipe reveals a tappable action tray while a full swipe executes an available non-destructive primary action

#### Scenario: Disabling one swipe side
- **WHEN** the user clears all actions for a swipe direction
- **THEN** swiping a task row in that direction performs no action

### Requirement: Cancel interrupted row swipes

When the platform cancels a row swipe at any distance, the app SHALL restore the row without dispatching its action.

#### Scenario: The platform cancels a swipe after the commit threshold

- **WHEN** the pointer is cancelled
- **THEN** the row returns to its original position and the task is unchanged

### Requirement: Honor device swipe actions on native list routes

With Native screens enabled, Android and iOS SHALL keep the native list when swipe preferences change. The web engine SHALL supply the available actions in the configured order with their labels and task intents. Empty directions SHALL do nothing. Existing edit permissions, scheduling rules and Undo SHALL apply. Preferences stay on the device. Offline writes use the usual operations and converge on sync.

#### Scenario: Choosing multiple actions or disabling one side

- **WHEN** a person chooses several actions on one side and disables the other
- **THEN** a short swipe on the enabled side reveals the choices and a full swipe invokes only an available non-destructive first action
- **AND** the other side performs no action, including after relaunch

#### Scenario: Unavailable action or interrupted gesture

- **WHEN** the original first choice is unavailable or the system cancels a gesture
- **THEN** releasing cannot run a secondary action
- **AND** read-only rows expose no writes and locked lists expose no rows

#### Scenario: Changing the setting and using older apps

- **WHEN** a person changes a choice while a native list is subscribed
- **THEN** the new row actions take effect without changing routes or replacing the native list
- **AND** a row without custom choices keeps the original completion and scheduling gestures, including with an older bridge

#### Scenario: Picker and hold menu

- **WHEN** a swipe requests a picker or title edit
- **THEN** an editable control appears above the native list for that task and closing it returns to the list
- **AND** the checkbox, hold menu, keyboard and reorder remain independent of swipe choices

#### Scenario: Restoring the default gestures

- **WHEN** a person restores both directions to their defaults
- **THEN** the same native list uses Complete or Reopen and Schedule as before

#### Scenario: Delete needs a tap

- **WHEN** Delete is first or alone on either side
- **THEN** a short or full swipe reveals the choices without deleting the task
- **AND** only tapping Delete moves the task to Trash and offers Undo

#### Scenario: Bounded swipe choices

- **WHEN** a version 5 shell receives a custom swipe action
- **THEN** the action has a 1 to 60 character id, a 1 to 40 character intent name and a label of at most 200 characters

#### Scenario: Edit from a native row

- **WHEN** a person chooses Edit on a native swipe and the web view has no keyboard focus
- **THEN** the native list steps aside for the title field and its Save and Cancel controls without waiting for a focus event
- **AND** closing the editor restores the native list

### Requirement: Configurable Android reminder notification actions
The Android shell SHALL let the user configure which 1 to 3 action buttons appear on reminder notifications (`Done`, `10 min`, `30 min`, `1 hour`, `3 hours`, `Tomorrow 9:00`, `Snooze until…`, `Dismiss`).

#### Scenario: Choosing custom notification actions
- **WHEN** the user opens Notification actions from Settings → Notifications and selects up to 3 actions
- **THEN** subsequent reminder notifications display those exact actions in the selected order

#### Scenario: Tapping a custom snooze action
- **WHEN** the user taps a configured snooze action such as `1 hour` or `Tomorrow 9:00` on a reminder notification
- **THEN** the reminder is snoozed to that target time and synced through the web app's op log

### Requirement: Honor absolute snooze targets

A custom snooze SHALL preserve its absolute target across an offline delay and schedule replacement, when the web bundle advertises absolute snooze support. Older bundles SHALL offer only the actions they support.

#### Scenario: Deliver a delayed snooze

- **WHEN** a snooze action arrives after its target
- **THEN** the original instant is retained

#### Scenario: Replace one slot
- **WHEN** a person replaces the second button with a fixed delay and the third with Snooze until…
- **THEN** the first button stays in place and the two snooze actions are available side by side

#### Scenario: Choose a date and time
- **WHEN** the person confirms a valid future local date and time for a still active reminder
- **THEN** Android queues that exact instant offline and the engine syncs it through the same reminder operation as a fixed snooze

#### Scenario: No valid choice
- **WHEN** the picker is cancelled, the time is invalid or the notification has been replaced or withdrawn
- **THEN** no reminder is rescheduled and no newer notification is dismissed

#### Scenario: One date and time picker
- **WHEN** a person chooses Snooze until… on a notification
- **THEN** the signed-in app opens the same editable date and time picker as a reminder card, and only confirmation for the active firing queues a snooze through the same engine operation

### Requirement: Add task from outside the app opens the native sheet

On Android with native screens on, Add task from the launcher shortcut, the quick settings tile or a widget's "+" SHALL open the native quick add sheet, as the + does, also when the app was not running; where the web app has no native sheet for the screen, its own sheet SHALL open. With native screens off the web app's sheet SHALL open as before.

#### Scenario: The shortcut from a closed app

- **WHEN** native screens are on, the app is closed, and someone picks Add task from the app icon's shortcuts
- **THEN** the app opens with the native quick add sheet and its title field focused

#### Scenario: A widget's "+" from a closed app

- **WHEN** native screens are on, the app is closed, and someone taps "+" on a widget
- **THEN** the app opens with the native quick add sheet, not the web composer over the Inbox

### Requirement: Workspaces in the native sidebar

With two or more workspaces, the `sidebar` view SHALL begin with a workspaces group titled with the current workspace (or All workspaces), listing All workspaces and the other workspaces. Choosing one SHALL switch the device there as the web switcher does, and the view SHALL follow. A locked encrypted account's view SHALL carry no workspace.

#### Scenario: Switching on a tablet

- **WHEN** native screens are on, the account has the workspaces Personal and Family, the device is in Personal, and the person opens the menu and chooses Family
- **THEN** the device switches to Family, the page moves on as the web switcher would, and the group's title names Family

#### Scenario: One workspace

- **WHEN** the account has one workspace
- **THEN** the native sidebar shows no workspaces group

### Requirement: The native sidebar draws the web's icons

The Android and iOS native sidebars SHALL draw beside each entry the icon the `sidebar` view names, or the entry's colour where it has one, and nothing for an icon they do not know.

#### Scenario: Android tablet

- **WHEN** the native sidebar is open on an Android tablet
- **THEN** Inbox, Today, Upcoming, More's entries and the menu's entries show their icons, and each project shows its colour

### Requirement: A page under the tablet rail

On a tablet the native frame SHALL draw a web page under its side rail to the window's edge and tell the page the rail's room in the `frame` event; the page SHALL keep its content clear of that room. A task's floating panel keeps its own width.

#### Scenario: Board on an iPad

- **WHEN** native screens are on and a project's board shows on a 1024 pt wide iPad
- **THEN** the page's background reaches the window's leading edge under the rail, and the board starts beside the rail

### Requirement: A widget's "+" adds to its own list

On Android, the "+" of the Today, Upcoming, Inbox and Project widgets SHALL open quick add on that widget's list, as the iPhone's List widget does: due today from Today, the list's default from Upcoming and Inbox, in the chosen project from a Project widget. With native screens on the native sheet SHALL open on that list; with them off the web app's sheet SHALL. A Project widget showing a saved view and the Quick add widget SHALL open quick add as before.

#### Scenario: Today widget
- **WHEN** someone taps "+" on the Today widget
- **THEN** quick add opens with today as the date

#### Scenario: Project widget
- **WHEN** someone taps "+" on a Project widget showing Home
- **THEN** quick add opens with Home as the project

#### Scenario: Quick add widget
- **WHEN** someone taps the Quick add widget
- **THEN** quick add opens on the screen on top, as before

### Requirement: Ring on time on Android
Settings → Notifications in the Android app SHALL offer **Ring on time**, off by default and stored on the device only, for phones that hold back ordinary reminders even with exact alarms, battery use and background activity allowed (GitHub issue #3661: ColorOS fires the alarm clock of an urgent reminder to the millisecond and drops the exact alarm of an ordinary one). While it is on, the web app SHALL mark every reminder it hands over that is not urgent with `onTime`, an additive field of the bridge contract's `ShellReminder`, and the Android app SHALL arm such a reminder as an alarm clock when exact alarms are allowed, as it arms an urgent one, and otherwise as before. The notification SHALL stay an ordinary reminder's: its channel, its sound or its silence, its actions; only an urgent reminder rings as an alarm. Android then shows the next reminder as the phone's next alarm, which the setting's description says. The iPhone app SHALL NOT offer the setting, and a shell that does not know the field ignores it. Turning the setting on or off SHALL hand the schedule over again at once.

#### Scenario: A ColorOS phone
- **WHEN** Ring on time is on and a task has an ordinary reminder at 19:05
- **THEN** the Android app arms it as an alarm clock, and at 19:05 the ordinary reminder notification shows

#### Scenario: An urgent reminder is unchanged
- **WHEN** Ring on time is on and a reminder is urgent
- **THEN** it is handed over as urgent, without `onTime`, and rings as an alarm as before

#### Scenario: The iPhone
- **WHEN** Settings → Notifications is open in the iPhone app
- **THEN** there is no Ring on time row

### Requirement: The Android first-run screen says when an address only works at home
While the address typed on the Android app's first-run screen, or the saved address it shows, is this device, a private IPv4 address (`10/8`, `172.16/12`, `192.168/16`), a link-local or unique-local address, or a `.local` name, the screen SHALL show "This address only works on your home network." with a link, "Use OpenTodo away from home", that opens the guide "Reach OpenTodo from outside your home" in the browser. The notice SHALL NOT block or delay connecting. Addresses in `100.64.0.0/10` (Tailscale, CGNAT), names without a dot other than `localhost` and public hosts SHALL get no notice. The notice touches no task data, so it has no offline or convergence behaviour of its own.

#### Scenario: A Home Assistant address
- **WHEN** the user types `http://192.168.1.10:8080`
- **THEN** the notice and its link show under the field, and Connect works as before

#### Scenario: A Tailscale address
- **WHEN** the user types `http://100.101.102.103:8080` or `https://homeassistant.tail1234.ts.net`
- **THEN** no notice shows

### Requirement: Both shells read a server address the same way
The Android and iOS shells SHALL turn an address typed on the first-run screen into the same result: the origin they open and whether it is plain `http`, the `https` address offered instead of plain `http` to a public host, or a refusal. Both SHALL send a host typed in Unicode in its ASCII (Punycode) form, and SHALL refuse a port outside 1 to 65535. The cases SHALL be kept in one fixture, `mobile/android/app/src/test/resources/server-address/cases.json`, which both shells' unit tests read, together with the hosts each counts as local. Reading an address touches no task data, so it has no offline or convergence behaviour of its own.

#### Scenario: A Unicode host on Android
- **WHEN** the user types `bücher.example` on the Android app's first-run screen
- **THEN** the app checks and opens `https://xn--bcher-kva.example`, as the iPhone app does

#### Scenario: A port out of range
- **WHEN** the user types `https://todo.example.com:99999` in either app
- **THEN** the address is refused as not an address

#### Scenario: A case added for one shell
- **WHEN** a contributor adds an address case to the fixture
- **THEN** both shells' unit tests check it, and a shell that reads it differently fails its own job

### Requirement: Project widget
The Android app SHALL offer a **Project** home-screen widget that lists one project's open tasks, the project chosen per widget. The widget SHALL show the project's name at the top with its count of open tasks and the time of the last update, a button that opens quick add, and the project's tasks (without kept subtasks) in the order the project's Display options choose (by position unless the user chose another order, as the project's list; GitHub issue #3230), each subtask after its parent, with each task's title, priority circle and, when set, due date, time, deadline and subtasks done of all, in a list that scrolls, up to the 20 the web app publishes per project, with a last line naming how many more tasks the project has that opens the project in the app. A tap on a task SHALL open it in the app. Adding the widget SHALL ask which project it shows, and a tap on the project's name SHALL show the list of projects over the home screen, without opening the app, the current one marked; picking one SHALL switch that widget to it. Each Project widget SHALL keep its own project, stored on the device only (it is not account data, is never an operation and does not sync), forgotten when the widget is removed or the person signs out. The list of projects SHALL be the projects the app's sidebar shows (neither archived nor trashed) in its order, of every workspace, at most 50. When the publication says the web app can complete tasks, each row SHALL have a completion circle that completes the task as the Inbox widget's does: hidden at once, completed by the web app through its own operations in a background run, stored on the device as an operation and synced with the next sync when offline, converging through the op log like any other completion, and shown again if no publication confirms it within 30 minutes. The widget SHALL read only data the web app published through the bridge with the Today list, stored in the app's private storage, SHALL follow the theme in light and dark, and SHALL never make a request of its own. While an encrypted account is locked, the web app SHALL publish each project's count alone, without names or tasks, and the widget SHALL show the chosen project's count without a name, titles or circles, and the list of projects SHALL ask the person to unlock the app. A widget whose project the publication no longer lists, and a publication from a web app that publishes no projects, SHALL leave the widget asking the person to choose a project or to open the app.

#### Scenario: One project on the home screen
- **WHEN** the person adds a Project widget and picks "Garden", whose open tasks are "Buy seeds" and "Plan the beds" with its subtask "Measure"
- **THEN** the widget shows "Garden" with 3 and lists the three in the project's order, "Measure" right after "Plan the beds"

#### Scenario: The project's own order
- **WHEN** the person orders "Garden" by Due date in its Display options
- **THEN** the widget lists its tasks by due date too, after its next update

#### Scenario: Switch project from the widget
- **WHEN** the person taps "Garden" at the top of the widget and picks "Work" in the list that appears over the home screen
- **THEN** the widget shows Work's tasks, and the app does not open

#### Scenario: Each widget its own project
- **WHEN** the person has two Project widgets, one on "Garden" and one on "Work", and switches the first to "Home"
- **THEN** the first shows Home's tasks and the second still shows Work's

#### Scenario: Complete from the Project widget
- **WHEN** the user taps the circle of "Buy seeds" in the Project widget
- **THEN** the row disappears and the count drops at once, and the web app completes the task in a background run, so the laptop shows it completed after the next sync

#### Scenario: Complete offline from the Project widget
- **WHEN** the phone has no network and the user taps a row's circle in the Project widget
- **THEN** the completion is stored on the phone as an operation and reaches the server with the next sync, and the widget does not list the task in the meantime

#### Scenario: The project is archived
- **WHEN** the project a widget shows is archived or trashed in the app
- **THEN** after the next publication the widget asks the person to choose a project

#### Scenario: Locked encrypted account
- **WHEN** the device is locked
- **THEN** the Project widget shows its project's number of open tasks without a name, titles or circles, and a tap on its top asks the person to unlock the app

#### Scenario: An older server
- **WHEN** the web app's publication carries no projects
- **THEN** the Project widget asks the person to open OpenTodo once

### Requirement: Quick add from a persistent notification on Android
The Android shell SHALL offer an optional ongoing notification for capturing tasks. It SHALL be off by default and set per phone in Settings → Capture → Quick add. The web app SHALL show the switch only in a shell that lists `quick-add-notification`.

Turning the switch on SHALL show a silent notification of minimum importance on its own channel:
- A tap on the notification SHALL open the app's quick add, as the quick-add widget does.
- Its Add task button SHALL take a title in the notification.
- The web app SHALL save the title in a background run of the app, through its own task operation, read with quick-add syntax. The task SHALL go to the Inbox unless a project is typed.
- The user SHALL stay in the app they were in.
- Offline, the task SHALL be stored on the phone as an operation and synced with the next sync, converging like any other new task.
- A reply SHALL create at most one task, also when the system runs the background run again.
- A reply the background run did not save SHALL come back as a notification that opens quick add with the text typed in.
- For an end-to-end encrypted account, the button SHALL open quick add instead of taking a title.

The notification SHALL come back after a reboot and after an app update. It SHALL go when the switch is turned off, on sign-out and on Change server.

On Android 13 and later, turning the switch on without the notification permission SHALL ask for it. A refusal SHALL leave the switch off, with a notice. While the user has blocked the notification's channel, the switch SHALL not read on.

The visible app SHALL never save a task from an address alone.

#### Scenario: Add a task from another app
- **WHEN** the notification is on and, while reading mail, the user pulls down the shade, taps Add task and sends "Call the plumber tomorrow 9am #Home"
- **THEN** the mail app stays in front, a task "Call the plumber" due tomorrow at 09:00 is created in the Home project, and it reaches the user's other devices after the next sync

#### Scenario: Add offline
- **WHEN** the phone has no network and the user sends "Buy milk" from the notification
- **THEN** the task exists on the phone in the Inbox and reaches the server with the next sync

#### Scenario: The run is repeated
- **WHEN** the phone ends the app's process after the task "Buy milk" was stored but before the background run finished, and the system runs it again
- **THEN** exactly one task "Buy milk" exists

#### Scenario: The reply could not be saved
- **WHEN** the user sends "Buy milk" from the notification and the background run ends without saving it
- **THEN** a notification "Buy milk" says the task wasn't added, and a tap opens quick add with "Buy milk" typed in

#### Scenario: Open quick add
- **WHEN** the user taps the notification itself
- **THEN** the app opens with quick add and its keyboard, and a task exists only after the user confirms

#### Scenario: Encrypted account
- **WHEN** the account uses end-to-end encryption and the user taps Add task
- **THEN** the app opens with quick add instead of a field in the notification

#### Scenario: Permission refused
- **WHEN** on Android 13 the user turns the switch on and refuses notifications
- **THEN** the switch stays off and the card says Android refused notifications for OpenTodo

#### Scenario: After a reboot
- **WHEN** the switch is on and the phone restarts
- **THEN** the notification is back without opening the app

#### Scenario: Sign out
- **WHEN** the user signs out or changes the server
- **THEN** the notification is gone and the switch reads off

#### Scenario: An address from another app
- **WHEN** another app opens the visible OpenTodo app at `/?add=Buy%20milk`
- **THEN** quick add opens with "Buy milk" and nothing is saved until the user confirms

### Requirement: Battery optimisation is explained on Android
The Android shell SHALL offer the bridge capability `battery-settings` from the visible app. Its method `batteryRestricted` SHALL answer whether Android restricts the app in the background (it is not exempt from battery optimisation), and `openBatterySettings` SHALL open the app's own page in the system settings, where the user lets it run unrestricted; the shell SHALL NOT ask with the system's direct exemption dialog and SHALL NOT change the setting itself. While the app is restricted, notifications are on for the device and delivery through UnifiedPush is off, Settings → Notifications SHALL show a notice that reminders set on other devices can arrive late, with **Allow** opening that page. The web app SHALL read the state again when it becomes visible, so the notice goes once the user returns with the app unrestricted. Nothing here changes task data or needs the network.

#### Scenario: A restricted app
- **WHEN** an Android user with notifications on and no UnifiedPush opens Settings → Notifications while the app is optimised by Android
- **THEN** a notice says reminders set on other devices can arrive late, with **Allow**

#### Scenario: Allow
- **WHEN** the user taps **Allow**, sets OpenTodo's battery use to Unrestricted and comes back
- **THEN** the notice is gone

#### Scenario: UnifiedPush on
- **WHEN** delivery through UnifiedPush is on
- **THEN** no battery notice shows

#### Scenario: An older shell
- **WHEN** the web app runs in a shell that does not list `battery-settings`
- **THEN** no battery notice shows and nothing is called

### Requirement: The Android schedule refreshes around reminders
Whenever the Android shell arms the handed-over schedule, it SHALL also arm one inexact wake-up, allowed while the phone is idle, ten minutes before the earliest reminder that fires more than eleven minutes later, replacing the one armed before; with no such reminder it SHALL arm none. The wake-up, and every reminder the shell shows from its own schedule, SHALL start one background refresh of the web app when there is a network (several at once share one), the same refresh a pushed reminder starts: the web app syncs and hands over the schedule and the widget data again. The wake-up SHALL be cancelled with the schedule on sign-out, on lock of an encrypted account and when the server changes. A refresh changes nothing but through the web app's own operations; offline, the alarms armed stay as they are and the refresh runs once the phone is online.

#### Scenario: Moved on the computer
- **WHEN** a reminder for 15:00 is armed on the phone and the user moves it to 17:00 on a computer at 13:00 while the phone's hourly refresh is held back
- **THEN** the phone refreshes at about 14:50 and the reminder rings at 17:00, not at 15:00

#### Scenario: Completed on the computer
- **WHEN** the task of a reminder armed on the phone is completed on a computer an hour before it is due
- **THEN** the refresh before the reminder drops it and it does not ring

#### Scenario: After a reminder rings
- **WHEN** a reminder rings on the phone
- **THEN** the app syncs in the background and the reminders and widgets reflect changes made elsewhere

#### Scenario: Nothing ahead
- **WHEN** the next reminder is five minutes away, or there is none
- **THEN** no wake-up is armed for it

### Requirement: Upcoming and calendar widgets
The Android shell SHALL offer an **Upcoming** widget and a **Calendar** widget beside the Today widget, both resizable, both using the theme's colours in light and dark at every size the launcher allows. Both SHALL read only data the web app published through the bridge with the Today list (while the app runs or during the hourly refresh), stored in the app's private storage, and SHALL never make a request of their own. The web app SHALL publish for every widget the tasks its own lists show: no kept subtasks and no tasks of archived or trashed projects.

The Upcoming widget SHALL list the open tasks the app's Upcoming lists after today, up to the 50 the web app publishes, in a list that scrolls, under a heading per day ("Tomorrow", then the weekday and date), each with its title and, when set, its time and project; a header with the count, a button that opens quick add, and the time of the last update. A tap on a task SHALL open it in the app, and a tap on the header SHALL open Upcoming. When the publication says the web app can complete tasks, each row SHALL have a completion circle that completes the task as the Today widget's does: hidden at once, completed by the web app through its own operations in a background run, stored on the device as an operation and synced with the next sync when offline, converging through the op log like any other completion, and shown again if no publication confirms it within 30 minutes. A repeating task completed this way SHALL appear under its next date as soon as a publication lists it there, and SHALL be advanced once per tick: a tick SHALL complete only the occurrence it was made on, and SHALL leave a task alone that another device or run has moved on since.

The Calendar widget SHALL show one month as six weeks starting on the app's first day of the week, today marked, and a mark under each day that has open tasks due (a multi-day task marks each of its days; a repeating task marks its next date). Upcoming's "Tomorrow", today's mark and the current month SHALL follow the app's day, including a day that starts after midnight. Arrows SHALL move between the current month and the five months after it, and each Calendar widget SHALL keep its own month. A tap on a day SHALL open that day in the app, and a tap on the month's name SHALL open the month; while the current workspace has Calendar switched off, both SHALL open Upcoming instead.

For an encrypted account, while the device is locked, the Upcoming widget SHALL show the count only, without titles or circles, and the Calendar widget SHALL show the month without marks. A publication from a web app that does not publish a widget's data SHALL leave that widget asking the person to open the app.

#### Scenario: Upcoming by day
- **WHEN** the web app publishes three tasks for tomorrow and one for Friday
- **THEN** the Upcoming widget lists three under "Tomorrow" and one under Friday's weekday and date, each with its time and project when set

#### Scenario: Complete from the Upcoming widget
- **WHEN** the user taps the circle of "Book the dentist", due tomorrow, in the Upcoming widget
- **THEN** the row disappears and the count drops at once, and the web app completes the task in a background run, so the laptop shows it completed after the next sync

#### Scenario: Complete offline from the Upcoming widget
- **WHEN** the phone has no network and the user taps a row's circle in the Upcoming widget
- **THEN** the completion is stored on the phone as an operation and reaches the server with the next sync, and the widget does not list the task in the meantime

#### Scenario: A repeating task in Upcoming
- **WHEN** the user ticks "Water the plants", repeating every two days, under Thursday
- **THEN** it leaves Thursday and, once the background run has published, is listed under Saturday

#### Scenario: A repeating task is advanced once
- **WHEN** the user ticks "Water the plants" under Thursday and another device completes the same occurrence before the background run applies the tick
- **THEN** the task is due on Saturday, not on Monday

#### Scenario: Kept subtasks stay out
- **WHEN** the account keeps open subtasks and "Plan trip" is completed while its subtask "Book hotel", due tomorrow, stays open
- **THEN** the Upcoming widget does not list "Book hotel" and the Calendar widget does not count it

#### Scenario: A day in the calendar
- **WHEN** the user taps the 18th, which carries a mark, in the Calendar widget
- **THEN** the app opens on that day

#### Scenario: Calendar switched off in the workspace
- **WHEN** the current workspace has Calendar switched off and the user taps a day in the Calendar widget
- **THEN** the app opens Upcoming

#### Scenario: Another month
- **WHEN** the user taps the next-month arrow twice in one Calendar widget
- **THEN** that widget shows the month after next with its marks, and another Calendar widget on the home screen keeps its own month

#### Scenario: Locked encrypted account
- **WHEN** the device is locked
- **THEN** the Upcoming widget shows the number of upcoming tasks without titles or circles, and the Calendar widget shows the month without marks

#### Scenario: An older server
- **WHEN** the web app's publication carries neither the Upcoming list nor the calendar days
- **THEN** both widgets ask the person to open OpenTodo once

### Requirement: Urgent reminders ring as alarms on Android
The Android app SHALL ring an urgent reminder it was handed as an alarm at its firing time: a notification on its own **Urgent reminders** channel that plays the phone's alarm sound on the alarm stream and repeats it until the reminder is answered, with the handed-over title or the generic text (the generic text on a locked screen that hides private notification content) and **Done**, **Snooze 10 min** and **Dismiss**, and a full-screen alarm over the lock screen with the same three buttons where Android allows full-screen notifications. Each button SHALL silence the alarm and apply the same action as the reminder notification's button, through the web app's own operation, at most once per firing however many times and wherever it is answered; the alarm screen SHALL close once the alarm is answered anywhere or its notification is gone. Swiping the notification away or opening the notification shade SHALL only silence it. An urgent reminder SHALL be armed as an exact alarm clock when the app may set exact alarms and inexactly otherwise. The app SHALL open Android's settings pages for exact alarms (Android 12 and later) and then for full-screen notifications (Android 14 and later) only when the user turns **Urgent** on in the visible app, only for a permission that is missing and at most once per device for each, never at launch, at a hand-over or from a background run. Without the full-screen permission the alarm SHALL be a heads-up notification that still rings; without notifications nothing SHALL ring. The app SHALL NOT ask for Do Not Disturb access: the alarm sounds where the user's Do Not Disturb rules let alarms through. Alarms SHALL survive a reboot, armed again once the phone is first unlocked after it, and follow the schedule like every reminder; a hand-over SHALL NOT silence an alarm that is ringing, and **Change server** SHALL. Nothing here changes task data; an action applies the reminder's own operation, offline first and synced like any reminder action.

#### Scenario: An urgent reminder with the phone locked
- **WHEN** an urgent reminder is due at 07:00, the phone is locked, exact alarms and full-screen notifications are allowed and the app is closed
- **THEN** at 07:00 the screen turns on with the task's title and the alarm sound repeats until the user taps Done, Snooze 10 min or Dismiss

#### Scenario: Snooze from the alarm offline
- **WHEN** the user taps Snooze 10 min on the alarm while the phone is offline
- **THEN** the alarm stops, the reminder's firing time moves by ten minutes as one reminder operation applied on the phone and synced later, and the alarm rings again ten minutes later

#### Scenario: Turning Urgent on asks once
- **WHEN** the user marks a reminder urgent for the first time in the visible app on Android 14, with neither exact alarms nor full-screen notifications allowed
- **THEN** Android's Alarms & reminders page opens, and when the user comes back the full-screen notifications page opens; marking another reminder urgent later opens neither

#### Scenario: Answered twice
- **WHEN** the alarm of a repeating task rings and the user taps Done on the notification while the alarm screen is open, then Done on the screen
- **THEN** the task moves to its next occurrence once and the screen closes

#### Scenario: Full-screen notifications refused
- **WHEN** an urgent reminder fires and full-screen notifications are not allowed
- **THEN** it shows as a heads-up notification that rings on the alarm stream until it is answered

#### Scenario: Do Not Disturb
- **WHEN** an urgent reminder fires while Do Not Disturb lets alarms through
- **THEN** it rings; under Total silence it does not sound

#### Scenario: After a reboot
- **WHEN** the phone restarts with an urgent reminder armed for later and is unlocked before its time
- **THEN** the alarm is armed again and rings at its time

#### Scenario: The hand-over while it rings
- **WHEN** an urgent reminder's alarm is ringing and the app hands the schedule over again, which no longer lists the reminder
- **THEN** the alarm keeps ringing until the user answers or swipes it away

### Requirement: Siri completes, reschedules and finds tasks
The iOS app SHALL offer App Intents to complete a task, reschedule a task and find tasks, answered by the web app's engine from its local data in a hidden run and written through the operation log, so they work offline. No Swift code SHALL read or write task data. While an encrypted account is locked, or the app is signed out, an intent SHALL change nothing and say so.

#### Scenario: Complete by voice
- **WHEN** the person asks Siri to mark "Call the plumber" done and one task matches
- **THEN** the task completes through the engine, offline as well, and Siri confirms it

#### Scenario: Locked account
- **WHEN** the account is encrypted and locked and the person asks Siri to find tasks due tomorrow
- **THEN** Siri says to unlock OpenTodo first, and no task title is read out

### Requirement: The server's own single sign-on runs in the system browser
When the person starts the server's own single sign-on in a shell (a main-frame navigation to the server's start route) and the server's health answer announces `app_sso`, the shell SHALL NOT load the start route in its web view. It SHALL open the start route in the system's authentication sheet (`ASWebAuthenticationSession` on iOS; on Android one named browser: the default when it offers Custom Tabs, else the first that does, else the default browser, and the web view when there is none to name, never the chooser) with a PKCE S256 challenge, a state of its own and `app_mode=link` when the start route carried `mode=link` (else `login`), and SHALL accept only the return to `opentodo://sso` carrying that state. With a code, the shell SHALL redeem it with its verifier from a page of the server in its web view, so the session belongs to the web view, and SHALL then show where the server's answer leads; with an error code, it SHALL show the sign-in screen with that code; when the sheet is closed, the screen SHALL stay as it was. A return the shell did not start, or with another state, SHALL change nothing. The verifier SHALL never leave the app, and SHALL survive the shell's process being stopped while the sheet is in front. Login walls in front of the server SHALL keep running in the web view.

#### Scenario: Google sign-in in the app
- **WHEN** the server signs in with Google and the person taps "Sign in with Google" in the Android or iPhone app
- **THEN** Google's page opens in the system's authentication sheet, and once the person chooses an account the sheet closes and the web app opens signed in, in the app

#### Scenario: Linking from Settings in the app
- **WHEN** a signed-in person links the provider from Settings → Account → Security in the app, within ten minutes of signing in
- **THEN** the provider's page opens in the sheet, and on return the identity is linked to the account signed in in the app, not to any session the system browser has

#### Scenario: Sheet closed
- **WHEN** the person closes the sheet before finishing
- **THEN** the app stays on the sign-in screen, signed out, and nothing opens in the system browser

#### Scenario: Provider refuses
- **WHEN** the provider refuses the sign-in in the sheet
- **THEN** the sheet closes and the app shows the sign-in screen with the error

#### Scenario: Forged return
- **WHEN** another app or a web page opens `opentodo://sso?code=…&state=…` with a code of its own
- **THEN** the app redeems nothing and stays as it was

#### Scenario: Older server
- **WHEN** the server's health answer does not announce `app_sso`
- **THEN** the start route loads in the web view, as in "Sign-in flows stay in the shell"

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

### Requirement: Quick actions on the app icon
The Android and iOS apps SHALL offer these quick actions when the app icon is long-pressed, in this order: "Add task", which opens quick add (the web app's `/?add=`), "Today", which opens the Today list (`/today`), "Voice note", which opens the notes page with the recording sheet up (`/notes?record=1`, change notes-on-the-go), and "Change server", which asks for confirmation and then does what "Change server" does for the first-run server screen. The labels SHALL be translated into every language the shell ships. A quick action SHALL open the app through the same deep link the widgets use, so it reaches only the configured server's web app. A quick action chosen while the app runs SHALL be handed to the running app, which keeps its state (an open sheet, a sign-in in progress) instead of being started again. At a cold start the action SHALL open its screen as the first page (the iOS app's offline start from its cached copy MAY open the start page instead, which is the page that copy holds); before a server is set, Add task and Today SHALL wait for the first-run screen and open once the server is connected, and Change server SHALL do nothing more than show that screen. The actions read and write no task data: adding works offline through the web app's own quick add, and nothing about them syncs.

#### Scenario: Add a task from the icon
- **WHEN** a signed-in user long-presses the app icon and chooses "Add task"
- **THEN** the app opens with quick add focused, also when the app was not running, and a task added offline appears in the list at once and syncs later

#### Scenario: A running app keeps its state
- **WHEN** the user has a task's sheet open, goes to the home screen and chooses "Today" in the icon menu
- **THEN** the same app comes forward and opens the Today list, without loading again from the start

#### Scenario: Today from the icon
- **WHEN** the user chooses "Today" in the icon menu
- **THEN** the app opens on the Today list, whatever start view is set in Settings

#### Scenario: Change server stays last and asks first
- **WHEN** the user chooses "Change server", the last item of the icon menu, including to start the app
- **THEN** the app asks for confirmation once, and nothing is removed until the user confirms

#### Scenario: Change server without a server
- **WHEN** the user chooses "Change server" before any server is set
- **THEN** the first-run screen shows, no confirmation is asked, and connecting a server does not ask to change it

#### Scenario: Translated labels
- **WHEN** the phone's language is German
- **THEN** the icon menu reads "Aufgabe hinzufügen", "Heute", "Sprachnotiz" and "Server wechseln"

#### Scenario: Before the first start
- **WHEN** the user chooses "Add task" before any server is set
- **THEN** the first-run screen opens, and quick add opens once the server is connected

### Requirement: A failed reload keeps the iPhone app's page
While a page of the server shows in the iOS shell, a reload or navigation of it that fails because the server cannot be reached, or that a newer one cancels, SHALL leave that page showing with its local data, and SHALL NOT replace it with the shell's offline screen; the web app reports that it is offline itself. Once a page of the server has loaded before, a pull to refresh or a page the shell opens (a widget, a reminder, a quick action) that has had no answer from the server within a few seconds SHALL stop, and the page that showed SHALL stay. The offline screen SHALL show only when no page of the server shows. Navigations the page starts itself, downloads and exports SHALL get no such deadline. This reads and writes no task data, stores nothing, and changes nothing that syncs; the web app syncs when the server answers again.

#### Scenario: Pull to refresh against a server that is off
- **WHEN** the iPhone app shows Today, its server switched off behind a VPN where the address never answers, and the user pulls to refresh
- **THEN** within a few seconds the refresh control ends and Today stays, with its locally stored tasks

#### Scenario: A reminder opens a task while the server is off
- **WHEN** the iPhone app shows Today, its server does not answer, and the user opens a task from a reminder
- **THEN** within a few seconds the load stops and the app stays on the page that showed, never on the offline screen

#### Scenario: A server that refuses the connection
- **WHEN** a page the shell reloads fails at once because the server refuses the connection
- **THEN** the page that showed stays

#### Scenario: Nothing shows yet
- **WHEN** the app's first load of a launch fails and the web view's copy is missing
- **THEN** the offline screen shows with Try again, as before

### Requirement: Tablets get keyboard, pointer and window support
On an iPad the shell SHALL pass hardware keyboard shortcuts to the page, SHALL list the app's main shortcuts in the system's shortcut overlay and send them to the page as the same shortcut ids, and SHALL let a trackpad or mouse act as a hover-capable fine pointer. On iPad and Android tablets the app SHALL run in split view, Stage Manager or freeform windows of any size and SHALL keep its state when the window is resized or a foldable changes posture. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: The shortcut overlay
- **WHEN** a person holds Cmd on an iPad with a hardware keyboard in the app
- **THEN** the system overlay lists New task, Search, Today, Inbox and Upcoming, and choosing one does what the same key does in the page

#### Scenario: Unfolding a foldable
- **WHEN** a person unfolds an Android foldable with a task open
- **THEN** the app keeps the task open and lays out for the wider screen without restarting

### Requirement: Foreground completion sound in mobile shells

A foreground Android or iOS shell that advertises task completion sound SHALL accept a fixed, content-free playback request from the configured server's main frame. It SHALL use system audio policy and remain quiet in iOS Silent mode and Android Silent or Vibrate mode. It SHALL neither change system volume nor interrupt ongoing media to play the cue. On iOS, any audio-session setting changed by the cue SHALL be restored when playback finishes, stops or fails, provided the cue still owns those settings. A background shell SHALL ignore the request. A client on an older mobile shell lacking the capability SHALL skip the cue.

#### Scenario: Silent phone
- **WHEN** completion sound is enabled and the user completes a task in the shell with silent mode enabled, or with vibrate mode on Android
- **THEN** the task completes and no cue is audible

#### Scenario: Playback is interrupted on iOS
- **WHEN** a completion cue temporarily changes the audio session and an interruption stops the cue
- **THEN** the shell restores the prior audio configuration if the session still has the cue configuration

#### Scenario: Older shell
- **WHEN** the web app runs in a mobile shell without the completion sound capability
- **THEN** task completion works and the web app neither calls the missing capability nor falls back to media playback inside that shell

### Requirement: Today list widget on the iPhone
The iOS app SHALL offer a **Today list** home-screen widget beside the Today widget, in the small, medium and large sizes, listing the tasks the Today widget lists (today's and overdue open tasks from the last publication), under a header with "Today" and the number of open tasks. Each row SHALL be drawn as the other list widgets' rows (widget rows like the app's), with the title only in the small size, and on iOS 17 and later, when the publication says the web app can complete tasks, SHALL have a completion circle that completes the task as the Today widget's circle does: hidden at once, completed by the web app through its own operations the next time the app runs, and shown again if no publication confirms it within 30 minutes. When more tasks are open than the widget has room for, its last line SHALL say how many more there are. A tap on a task SHALL open it in the app, and a tap anywhere else SHALL open Today. While an encrypted account is locked, the widget SHALL show the count without titles or circles; before the app has published, it SHALL ask the person to open the app. It SHALL read only the publication the Today widget reads and SHALL never make a request of its own. The Today widget SHALL stay as it is.

#### Scenario: Tick off the day from a small widget
- **WHEN** Today holds "Call the plumber" and "Water the plants" and the person has a small Today list widget on iOS 17
- **THEN** the widget lists both with a circle, and a tap on the circle of "Water the plants" hides it and drops the count to 1 at once

#### Scenario: More than fit
- **WHEN** nine tasks are open for today and the widget is medium
- **THEN** it lists the first four and its last line says "+5 more"

#### Scenario: Open Today
- **WHEN** the person taps the widget outside a task
- **THEN** the app opens on Today

#### Scenario: Locked encrypted account
- **WHEN** the account is locked
- **THEN** the widget shows the count of today's tasks without titles or circles

### Requirement: Task names in the Calendar widget
The web app SHALL publish with the Calendar widget's data, for each date of the current month's and the next month's grids, the first open tasks of that day (at most three, timed tasks first by time, then by priority, then by title), each with its id, title and project colour, followed by that day's completed tasks up to three in all, and the number of tasks completed on each day up to today. While an encrypted account is locked it SHALL publish neither. The Android Calendar widget SHALL list in each cell of the shown month the titles that fit its height, up to three, each on a chip in its project's colour, then "+N" for the day's other tasks; a widget too small for titles SHALL keep the marks. A tap on a title SHALL open the task over that day, and a tap elsewhere in the cell SHALL open the day as before. Completed tasks SHALL appear only when the widget's "Completed tasks" setting is Show, crossed out after the open ones, and SHALL count in "+N" only then.

#### Scenario: Names in the month
- **WHEN** the 18th has "Dentist" at 09:00, "Order seeds" and three more open tasks, and the Calendar widget is tall enough for two titles
- **THEN** the 18th's cell lists "Dentist", then "Order seeds", then "+3"

#### Scenario: A title opens its task
- **WHEN** the user taps "Dentist" in the 18th's cell
- **THEN** the app opens the task over the 18th's day

#### Scenario: Completed tasks shown
- **WHEN** the widget's Completed tasks setting is Show and yesterday had one open and two completed tasks
- **THEN** yesterday's cell lists the open task, then the completed ones crossed out

#### Scenario: Locked account
- **WHEN** the account is encrypted and the device is locked
- **THEN** the Calendar widget lists no titles

#### Scenario: An older web app
- **WHEN** the publication carries no titles
- **THEN** the Calendar widget shows the marks as before

### Requirement: A widget's background
Each Android widget's sheet SHALL offer "Background" at 100%, 75%, 50%, 25% and 0%, kept per widget beside its theme, applied to the widget's surface in light and dark; on Android versions before 12 the background SHALL stay solid. Removing a widget SHALL forget its choice.

#### Scenario: A see-through widget
- **WHEN** the user picks 50% in a Today widget's sheet on Android 14
- **THEN** that widget's background lets the wallpaper show through at half opacity, and another Today widget keeps its own

### Requirement: Calendar widget on the iPhone
The iOS app SHALL offer a Calendar widget in the medium size (this week and the next) and the large size (the current month starting on the app's first day of the week), today marked, each day's titles and "+N" as on Android, and a "Show completed" setting per widget. It SHALL read only the publication the app stores in its app group and never make a request. A tap on a title SHALL open the task over its day, a tap elsewhere in a day SHALL open that day, and while the current workspace has Calendar switched off both SHALL open Upcoming instead. Before the app has published, the widget SHALL ask the person to open the app.

#### Scenario: The month on the Home Screen
- **WHEN** the user adds the large Calendar widget and the app has published
- **THEN** the widget shows the current month with today marked and the first titles of each day

#### Scenario: Calendar off in the workspace
- **WHEN** the workspace has Calendar switched off and the user taps a day
- **THEN** the app opens Upcoming

### Requirement: The running Focus session outside the app
A shell with the `focus` capability SHALL offer `publishFocus(json)`, and SHALL show the last state the web app published while the app is in the background or the phone is locked. The state holds whether a session runs, is paused, is done or none runs; the phase and break kind; the cycle position; the time accumulated before the current stretch; since when the current stretch runs; the planned end of a timed phase; and the task's title only when the device's "include task titles" option is on and the account is not encrypted.

The iOS shell SHALL show a Live Activity on the lock screen and in the Dynamic Island. The Android shell SHALL show an ongoing notification on a "Focus" channel of low importance. Both SHALL show the title (or "Focus session"), the phase ("Work · 2 of 4", "Short break", "Paused") and a clock the system advances by itself: counting down to the planned end for a timed phase, up for Flowtime, and frozen while paused. A tap SHALL open `/focus`. A **Pause** or **Resume** action SHALL open the app at `/focus?action=pause` or `/focus?action=resume`.

When the planned end passes without a new publication, the shell SHALL show the session as done, and on iOS it SHALL do this through the activity's stale date. The shell SHALL replace what it shows with each publication, and SHALL show at most one activity or ongoing notification. It SHALL remove both, and the stored state, on `none`, on sign-out, and when the server is changed. It SHALL honour the system's switch for Live Activities or for the channel. The payload SHALL be part of the shared bridge fixtures.

#### Scenario: Pomodoro on the lock screen
- **WHEN** the user starts a 25-minute Pomodoro work session on "Write the report" in the iOS app, with task titles allowed on the device, and locks the phone
- **THEN** the lock screen shows "Write the report", "Work · 1 of 4" and a clock counting down from 25:00 that keeps running while the app is suspended

#### Scenario: Paused from the lock screen
- **WHEN** the user taps Pause on the Live Activity
- **THEN** the app opens on the Focus screen with the session paused and its time entry stopped, and the activity shows "Paused" with the frozen time

#### Scenario: Flowtime on Android
- **WHEN** a Flowtime session runs in the Android app and the user leaves the app
- **THEN** an ongoing notification shows the title and a clock counting up, without the app running

#### Scenario: Encrypted account
- **WHEN** the account uses end-to-end encryption and a session runs
- **THEN** the activity and the notification read "Focus session" and no title was handed to the shell

#### Scenario: Ended while the app sleeps
- **WHEN** a timed session's planned end passes while the iOS app is suspended
- **THEN** the activity reads "Session done", and it is removed once the web app next publishes or after the system's limit

#### Scenario: Live Activities switched off
- **WHEN** the user turned off Live Activities for OpenTodo in iOS settings and starts a session
- **THEN** no activity appears, the session runs as before, and the session-end notification still arrives

#### Scenario: Killed and reopened
- **WHEN** the app is killed during a session and opened again
- **THEN** the web app publishes the stored state and the existing activity is updated, not duplicated

### Requirement: Session-end notification from the shell
A shell with the `focus` capability SHALL schedule a local notification at the planned end of each timed phase it was handed: "Session done" for work, "Break over" for a break, naming the task only when a title was handed over. It SHALL reschedule it on each publication and cancel it when the session is paused, done or none runs. On Android it SHALL use the exact alarm the reminders use, and fall back to an inexact one when exact alarms are denied. A tap SHALL open `/focus`.

#### Scenario: Session ends in the background
- **WHEN** a 25-minute session runs in the Android app, the user switches to another app, and the 25 minutes pass
- **THEN** a "Session done" notification appears at the end, and tapping it opens the Focus screen with the done state

#### Scenario: Paused before the end
- **WHEN** the user pauses the session five minutes before its planned end
- **THEN** the scheduled notification is cancelled and none arrives

#### Scenario: Exact alarms denied
- **WHEN** the Android user denied exact alarms
- **THEN** the session-end notification is scheduled inexactly and the ongoing notification still shows the clock

### Requirement: The drawer follows the finger in the Android app
In the Android app on a phone, a drag to the right SHALL pull the closed menu drawer in and a drag to the left SHALL push the open one out, with the drawer's edge and its scrim moving as the finger moves. On release a flick SHALL decide by its direction, and otherwise the drawer SHALL settle on the side it is closer to. A drag that starts within 48 pixels of the left edge SHALL always be the drawer's. Elsewhere a drag SHALL be the drawer's only where nothing under the finger uses sideways moves: task rows, sideways scrollers that can still scroll that way, sliders and the field being edited SHALL keep theirs. A move that is more vertical than horizontal SHALL scroll. With the drawer closed, the system's left-edge gesture SHALL move it the same way; completed it SHALL leave the drawer open and cancelled it SHALL leave it closed. That needs Android 16: before it the system keeps the outermost edge for Back and tells the app only that Back happened, so there a swipe the system takes for Back SHALL stay an ordinary Back and SHALL NOT move the drawer, and a drag that starts just beside it is the drawer's. With the drawer open, "Back stays inside the Android app" says what that gesture does. When the gesture takes over a drag that already runs, the drawer SHALL go on from where it is. A drawer that is still settling SHALL be caught where it stands, in either direction. While a dialog or a native sheet is open no drag SHALL move the drawer; one that opens during a drag, a second finger or a change of the window's width SHALL end the drag where it began. With reduced motion the drawer SHALL NOT follow and SHALL open or close on release. The menu button, a tap beside the drawer and Back SHALL do the same without dragging. In a right-to-left language the drawer comes from the right and SHALL follow the touches that reach the page; the app's own left strip and lists SHALL keep their previous gestures. The app SHALL list `drawer-drag` and the page SHALL mark that it knows the drag; without either, both SHALL keep their previous gestures and strips. The app SHALL tell only a page of its own server about a finger, and a new document SHALL hear nothing of an old drag. The drag changes nothing stored and works offline.

#### Scenario: Pull it in
- **WHEN** a person drags right from the left of Today and stops half way without letting go
- **THEN** the drawer stands half way in, at the finger, and the scrim is half as dark

#### Scenario: Push it out
- **WHEN** the drawer is open and the person drags left on it or beside it, and lets go past the middle
- **THEN** the drawer goes out and the screen behind it is as it was

#### Scenario: Let go early
- **WHEN** a person pulls the drawer in by a third, holds still and lets go
- **THEN** the drawer goes back out and nothing opens

#### Scenario: A flick
- **WHEN** a person flicks right from the left edge over a short distance
- **THEN** the drawer opens

#### Scenario: A task row keeps its swipe
- **WHEN** a person swipes right on a task row, starting in the middle of the row
- **THEN** the row's own swipe action runs and the drawer stays closed

#### Scenario: A dialog is open
- **WHEN** a dialog is open and the person drags right from the left edge
- **THEN** the drawer stays closed

#### Scenario: Caught on its way
- **WHEN** the drawer is let go and still going out, and the person puts a finger down and drags right
- **THEN** the drawer goes on from where it was caught and does not jump

#### Scenario: A second finger
- **WHEN** a second finger comes down while the drawer is half way in
- **THEN** the drawer goes back out, and neither finger moves it until both are up

#### Scenario: The system's edge before Android 16
- **WHEN** a person on Android 14 with gesture navigation swipes right from the outermost left edge
- **THEN** that is Back as before and the drawer does not move, and the same swipe from 32 pixels beside the edge pulls the drawer in

#### Scenario: An older app
- **WHEN** an app from before this shows the new web app and a person swipes a task row from 35 pixels beside the edge
- **THEN** the row's own swipe runs, as before

#### Scenario: An older server
- **WHEN** the app shows the web app of a server that does not know the drag, and the person swipes from the left edge
- **THEN** the app goes back or opens the menu as it did before

### Requirement: Habit widget
The Android app SHALL offer a resizable **Habit** home-screen widget that tracks one chosen habit per widget instance. Adding the widget SHALL ask which habit it tracks (`HabitPickActivity`, also reconfigurable from the launcher), storing the choice on the device only (never synced as an operation, forgotten when the widget is removed or the user signs out). The widget SHALL read only the habits published by the web app through `publishWidget` and stored in private device storage, follow the system light and dark theme, and never make network requests of its own. The widget SHALL adapt its layout to its resized dimensions: a compact 1×1 tile where tapping toggles today's check-in; a wide/medium card with a dedicated check-in toggle button, habit title, streak or daily progress (tapping title/card opens `/habits/<id>` in the app), and a 7-day dot strip when wide enough; and a tall/large card (2×2 and larger) displaying a 4-week (28-day) history grid alongside the header and toggle button. When the publication lists `habit-check` in `actions`, tapping the toggle SHALL immediately reflect the checked or unchecked state locally in the widget, queue the dated action on the phone, and schedule a hidden web run using the saved app even offline. Only the web engine may write check-ins. A server without a habit publication SHALL show an update prompt. Offline check-ins SHALL remain queued until connectivity returns and converge through the op log, and unconfirmed optimistic toggles SHALL expire after 30 minutes. Changes made in the app or synced from other devices SHALL update the widget on the next publication, and the widget SHALL advance today's state at the app's logical day start. While an encrypted account is locked, the web app SHALL publish only each habit's id, checked state and streak without title, unit or day history, and the widget SHALL hide titles, history and toggle actions while asking the user to unlock the app when picking a habit.

#### Scenario: Pick a habit and check in from the home screen
- **WHEN** the user adds a Habit widget, selects "Meditate", and taps its check button
- **THEN** the widget immediately shows "Meditate" checked for today with an incremented streak, and the background worker submits the check-in through the op log so other devices see it after sync

#### Scenario: Untick today's check-in from the widget
- **WHEN** "Meditate" is already checked for today and the user taps its check button in the widget again
- **THEN** the widget immediately shows it unchecked for today and the background worker submits the cleared state for that date

#### Scenario: Synced change from another device
- **WHEN** the user checks in "Meditate" on another device and the phone syncs and republishes widget data
- **THEN** the Habit widget updates to reflect the checked state, streak and history grid

#### Scenario: Offline toggle converges on reconnect
- **WHEN** the phone is offline and the user toggles a habit in the Habit widget
- **THEN** the widget reflects the toggle immediately, the phone keeps the dated action in its local queue, and the worker submits it through the op log once the device reconnects

#### Scenario: Resize from 1×1 to 2×2
- **WHEN** the user resizes a Habit widget from 1×1 to 2×2 on the home screen
- **THEN** the widget redraws from the compact single-tap tile into the expanded layout showing the title, streak, check toggle button and 4-week history grid

#### Scenario: Locked encrypted account
- **WHEN** the encrypted account is locked
- **THEN** the Habit widget shows no habit title, no history dots and no toggle action, and the habit picker asks the user to unlock OpenTodo

#### Scenario: 2×1 horizontal layout preserves readable title and streak
- **WHEN** the user places a single Habit widget in a 2×1 home-screen slot (`minWidth >= 100dp` and `minHeight < 110dp`)
- **THEN** the widget uses its horizontal wide layout so the habit title and streak sit cleanly beside the check button without clipping, showing the 7-day dot strip only when width and height allow

#### Scenario: Optional tiny-habit check-in button
- **WHEN** the user enables the optional Tiny Habit button in `HabitPickActivity` (off by default) and taps it in the single Habit widget
- **THEN** the widget optimistically records a tiny check-in (`:tiny`) and syncs it through the op log, while tapping the main check button upgrades a tiny check-in to a full check-in

### Requirement: Replay dated widget actions safely

A widget action SHALL survive background interruption, preserve its original date and apply once on retry. A retry SHALL use the same amount target published by the engine.

#### Scenario: Check in before midnight

- **WHEN** the worker resumes after midnight
- **THEN** the check-in is applied to its original day

### Requirement: Confirm the dated habit action

A habit widget worker SHALL accept only a receipt matching the queued habit, logical day, action and optional amount. The web engine SHALL confirm an already satisfied request or a successful local write for that day. A refresh while the worker is saving SHALL preserve the action. Offline, the app SHALL keep the operation locally and retry sync on reconnect without replaying a confirmed action. The widget and other devices SHALL converge through the ordinary op log.

#### Scenario: An earlier publication finishes last
- **WHEN** a newer handover has confirmed the check and an older unlocked snapshot arrives
- **THEN** the widget keeps the newer check

#### Scenario: The action completes before the observer loads
- **WHEN** a dated check has been saved before the worker starts waiting for its result
- **THEN** the app acknowledges that check without waiting for the timeout

#### Scenario: A different or unavailable habit
- **WHEN** the worker receives a receipt for a different check or its engine cannot save the requested day
- **THEN** the worker leaves the request unconfirmed

#### Scenario: A stale weekly series
- **WHEN** a person checks a habit whose previous due day is earlier than the day shown on the widget
- **THEN** the check applies to the day shown even when the previous due day is still open

#### Scenario: An answered reminder
- **WHEN** a shell supports dated withdrawals and a widget checks in the habit
- **THEN** the app hands over the answered reminders before the background page closes

### Requirement: Habit widgets change with the current cycle

The engine SHALL tell the widget when a check or progress lasts beyond the logical day and which day holds a completed cycle’s check. The Android widget SHALL redraw from its private copy at the configured day start, when added or restored, and after restart, app update or a clock or time zone change. Rollover SHALL work offline without writing, moving or clearing a record. The widget SHALL calculate the date again on tap, keep an undo on the day of the displayed check and accept synced corrections on the next publication. The usual dated operations SHALL converge through the op log. A locked publication SHALL reveal no cycle dates or actions.

#### Scenario: An offline morning
- **WHEN** a daily habit or amount was checked yesterday and the logical day begins with no connection
- **THEN** the check and today’s amount reset, yesterday’s record stays on yesterday, and the next tap checks the new day

#### Scenario: Week and month boundaries
- **WHEN** a once-weekly or once-monthly habit has been checked
- **THEN** the check remains through the last logical day of the configured week or calendar month and clears on the first day of the next cycle, including after a refresh

#### Scenario: Several check-ins in one period
- **WHEN** one day of a three-day weekly target has been recorded
- **THEN** the next logical day offers a new check with the count still at one, the third check holds through the week, and the next week starts at zero

#### Scenario: Correcting a carried check
- **WHEN** the person undoes a weekly check on a later day of that week
- **THEN** the action names the day actually checked and leaves the other days alone

#### Scenario: A late redraw
- **WHEN** a clock change, reboot or app update passes a day start before a new publication arrives
- **THEN** the widget shows the current cycle from local data and schedules the following day

#### Scenario: An older tiny check
- **WHEN** a tiny check still covers the current cycle and the history grid no longer contains its date
- **THEN** it remains a tiny check and upgrading it targets the original date

#### Scenario: Travelling to an earlier date
- **WHEN** a time zone change moves the local date back while a check is still within its cycle
- **THEN** the widget keeps checks made on or before that date and hides future checks

#### Scenario: An older widget publication
- **WHEN** an app update finds an unlocked habit publication without cycle dates
- **THEN** it redraws locally and requests one connected refresh so the engine can restore checks from earlier in the current cycle
