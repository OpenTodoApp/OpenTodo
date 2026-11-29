# Design

## D1. A deadline on the page under the launch screen, not a reachability probe

The web view has no connect timeout of its own; Android's TCP gives up on an address that drops packets after about two minutes. The shell already sees every request of the server's origin in `shouldInterceptRequest`, so a page (a main-frame request) that goes to the network while the launch screen holds (a cold start, a new server, Try again) gets a ticket (`AnswerWatch`). The ticket is taken in that call, on the web view's network thread, before any answer to the request can arrive (`AnswerWatch` is synchronized); only the timer is posted. Anything that comes back voids it: the first request for a file of the page (which needs no drawing, unlike `onPageCommitVisible`, which the cold start's pre-draw listener on Android 12 and later holds back), the page becoming visible, its load finishing, a redirect, an error, a certificate failure, a download, a newer page, and a rebuilt web view. A ticket still due at the deadline means the server never answered: the shell stops the load and decides with `ShellCache.whenUnanswered`.

Only pages under the launch screen are watched. A navigation, a download or an export later in the app keeps waiting for the network as before, so a slow export is never cut short and a slow page inside the app never flips to the copy.

Answers carry no identity: a late answer of an older page voids a newer ticket. That errs towards waiting, which is the old behaviour, never towards cutting a load short.

A probe before every load (a health request, a private-address check against the current network) was rejected: it adds a round trip to every open at home, and a private address can be reachable through a VPN.

## D2. Deadlines

- **With a copy: 3 seconds.** The shell opens the copy and extends the same launch-screen hold (`LaunchHold.extend`) by another cap, so the launch screen goes with the copy's page and never shows an empty web view. It is the same object, because on Android 12 and later the cold start's pre-draw listener holds the first frame only while `hold === h`. A page the copy does not hold (`/t/…`, `/api/…`) opens the app's start from the copy instead of going back to the network. Opening the copy for a server that was only slow loses nothing: the web app is local-first and syncs when the server answers, and the next open loads from the server again.
- **Without a copy: the launch screen's cap (5 seconds).** At the cap, a page still waiting is unreachable and the error screen replaces the launch screen directly. The shell has no copy on the first open after setup (which just reached the server), after Change server, and whenever the copy could not be stored (a server whose `/sw.js` lists no app shell, a refresh that failed or ran out of space).

A page the copy does not hold that goes unanswered while the copy is already served shows the error screen, so the copy is never reopened in a loop.

## D2a. Try again opens a page

Stopping a first load that never committed leaves the web view on no page, so a plain reload opens nothing. The error screen keeps the page that failed, and Try again opens it (`ShellCache.retryUrl`): the failed page, else the server's page the web view shows, else the app's start, never another origin.

## D2b. The launch screen requirement

"Launch screen until the page shows" capped the launch screen at five seconds and then showed the web view. On Android it now has two exceptions: a server that has not answered at all gets the error screen instead of the web view at the cap, and opening the copy extends the launch screen until the copy's page can be drawn.

## D3. Data

None: no field, no op, no stored state. Offline behaviour is the existing Offline start; convergence is unchanged, since the copy runs the same web app on the same local data. No dependency, no size change.
