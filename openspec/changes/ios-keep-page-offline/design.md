# Design

## D1. Which page shows

`loaded` is true from the end of a load (`didFinish`) until the shell replaces the page. `load()` (a launch, Try again, leaving a sign-in page, the page's process ending) now sets it false first, since it means "open the app again": its failure still goes to the cache or the offline screen. A navigation that fails before it commits (`didFailProvisionalNavigation`) leaves the committed page alive in WKWebView, so with `loaded` true and an offline or cancelled failure (`keepsPage`) the shell returns without touching `loaded` or `failure`. Before, a cancelled navigation also set `loaded` false.

Other failures (an untrusted certificate, any other error) keep their screen, as before: they need the person to act.

## D2. The deadline after the first load

`watchForAnswer` is armed by the pull to refresh and by `open(path:)` when a page of the server shows (no sign-in page) and the cache holds a copy, as for `load()`. At the deadline the load is stopped; with a page showing nothing else happens (the refresh control ends), otherwise the offline failure is recorded as before. Navigations the page starts itself are not armed: a server's slow attachment or export is not cut, and the page stays usable while they wait.

A probe of the server before the reload was rejected, as in `ios-unreachable-server` D1.

## D3. Data

No field, no op, nothing stored, no dependency, no size change. Offline behaviour is the page that showed, running on its local data; convergence is unchanged, since the web app syncs when the server answers.
