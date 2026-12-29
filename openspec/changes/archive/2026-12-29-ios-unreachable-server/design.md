# Design

## D1. A deadline on the first load, as on Android

WKWebView has no connect timeout the shell can set short for a page load without also cutting a slow server short everywhere, and the request's own timeout is a minute. `load()` (a launch, Try again, leaving a sign-in page, the page's process ending) takes a ticket from `AnswerWatch`. Any answer of the server voids it: the main frame's response (`decidePolicyFor navigationResponse`, the earliest signal, before commit and before a download), a redirect (a main-frame policy decision while a navigation is provisional), or an error other than a cancellation (a cancellation is a newer load replacing this one). A ticket still due after 3 seconds stops the load and goes through `record` as `NSURLErrorTimedOut`, so it takes the existing path of an offline failure: once per launch, the cache (`returnCacheDataDontLoad`); after that, the offline screen. A newer `load()` replaces the ticket, so an older deadline does nothing.

Only with a copy, as on Android (`watchAnswer` returns without `hasShell()`): the deadline is armed only once a page of this origin has finished loading (`Prefs.loadedOrigin`, the origin's signature, set in `didFinish`, cleared by Change server and when the load from the cache itself fails, so an evicted cache does not keep cutting a slow server at 3 seconds). Without a copy (a first start, a new server) the load waits for the system as before, so a server always slower than 3 seconds still opens, and the launch screen's cap and the error follow as they did.

Opening from the cache starts the launch screen's cap again when nothing shows yet (`holdLaunch`, Android's `LaunchHold.extend`): the cap began when the shell was made, and the deadline only after it, so the cached page would otherwise have under two seconds to draw before an empty web view showed. The cached page, or the offline screen, follows the launch screen with no empty web view between them. Opening the cache for a server that was only slow loses nothing: the web app is local-first and syncs when the server answers, and the next open loads from the server again. `open(path:)` and every later navigation get no deadline.

A reachability probe before every load was rejected, as on Android: it adds a round trip to every open, and a private or Tailscale address can be reachable through the VPN.

## D2. Which errors are offline

The load from the cache failing for no named reason (`returnCacheDataDontLoad` with nothing stored, likely `NSURLErrorResourceUnavailable`) reads as offline; later failures keep their own kind, so the screen says "No connection to your server." rather than "The app could not be loaded" (`failureKind`).

`kind(of:)` keeps its URL error codes and adds `NSPOSIXErrorDomain` connection errors (`ECONNREFUSED`, `EHOSTUNREACH`, `EHOSTDOWN`, `ENETUNREACH`, `ENETDOWN`, `ETIMEDOUT`, `ECONNRESET`, `ECONNABORTED`), which a VPN tunnel can surface unwrapped. Before, those read as "The app could not be loaded" and never opened the cache. Any other POSIX code stays `other`.

## D3. The page's process ending

`webViewWebContentProcessDidTerminate` called `reload()`, which goes to the network with nothing on screen and, with the page already counted as loaded, no deadline. It now calls `load(path:)` with the page of the server that showed, so the deadline and the cache apply. A sign-in page of another origin reloads as before.

## D4. Data

No field and no op. The shell stores one string in its own preferences, the origin whose page last loaded, cleared with the server. No synced state, no dependency, no size change. Offline behaviour is the existing offline start from the cache; convergence is unchanged, since the cached page runs the same web app on the same local data.
