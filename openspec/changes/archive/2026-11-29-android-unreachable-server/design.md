# Design

## D1. A deadline on the page, not a reachability probe

The web view has no connect timeout of its own; Android's TCP gives up on an address that drops packets after about two minutes. The shell already sees every request of the server's origin in `shouldInterceptRequest`, so a page (a main-frame request) that goes to the network gets a ticket (`AnswerWatch`). Anything that comes back voids it: the page becoming visible (`onPageCommitVisible`), its load finishing, a redirect, an error or a certificate failure, and so does a newer page. A ticket still due at the deadline means the server never answered: the shell stops the load and decides with `ShellCache.whenUnanswered`.

A probe before every load (a health request, a private-address check against the current network) was rejected: it adds a round trip to every open at home, and a private address can be reachable through a VPN.

## D2. Two deadlines

- **With a copy: 3 seconds**, under the launch screen's 5-second cap, so the launch screen goes straight to the app and never shows an empty web view. Opening the copy of a server that was only slow loses nothing: the web app is local-first and syncs when the server answers, and the next open loads from the server again.
- **Without a copy: 10 seconds**, then the error screen. This only happens on the first open after setup, which just reached the server, so the longer wait gives a slow first answer its chance.

A page the copy does not hold (a task page) that goes unanswered while the copy is served shows the error screen, so the copy is never reopened in a loop.

## D3. Data

None: no field, no op, no stored state. Offline behaviour is the existing Offline start; convergence is unchanged, since the copy runs the same web app on the same local data. No dependency, no size change.
