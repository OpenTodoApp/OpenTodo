## 1. iPhone shell

- [x] 1.1 `AnswerWatch` (ticket, answer, newer load) and the 3 s deadline under the five-second cap, armed only with a copy (`hasCopy`); `kind(of:)` counts the POSIX connection errors as offline, and `failureKind` a failure after the cache was tried. Verified by `OfflineStartTests.testAServerThatNeverAnswersMeetsTheDeadline`, `testConnectionFailuresCountAsOffline`, `testTheDeadlineNeedsACopy` and `testACacheMissReadsAsOffline` in `make ios` (CI's iOS job, in the merge queue)
- [x] 1.2 `ShellController.load` takes a ticket, voided by the main frame's response, a redirect or an error other than a cancellation; at the deadline it stops the load and records it as offline (the cache once, then the offline screen); the page's process ending loads the server's page again through `load`; `didFinish` of a server page stores `Prefs.loadedOrigin` (cleared by Change server); opening from the cache restarts the launch screen's cap while nothing shows (`holdLaunch`). Verified by code review and the unit tests of 1.1

- [x] 1.4 The load from the cache failing forgets the copy (`Prefs.loadedOrigin`), and only that failure reads as offline (`plan`, `failureKind`); the debug reset forgets it too. Verified by `OfflineStartTests.testAFailedCacheLoadForgetsTheCopy` and `testACacheMissReadsAsOffline` in `make ios`
- [ ] 1.3 On an iPhone (built with Xcode): open the app once on a server reached over Tailscale, switch the server off, then (a) relaunch: the cached Today shows within about 3 s with no black screen; (b) leave it in the background until iOS ends its page (or end it from Safari's Web Inspector) and open it: the same; (c) with the cache cleared (Change server, then back): the offline screen with Try again; (d) with the server back, the app syncs. Observable on the device Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).

## 2. Check

- [x] 2.1 `make openspec-validate`, `make docs` and `make docs-check`
