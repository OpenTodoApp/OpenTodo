## 1. Android shell

- [x] 1.1 `AnswerWatch`, `LaunchHold.extend` and `ShellCache.whenUnanswered`/`copyUrl`: an unanswered page is due, an answer or a newer page voids it, the extended hold covers the copy's load and is never revived once shown, without a copy the error screen follows, the copy never opens twice, and a page the copy cannot serve opens the app's start; verified by `AnswerWatchTest` (with `ShellCacheTest` and `LaunchHoldTest`, compiled and run on the JVM)
- [x] 1.2 `MainActivity` gives a page of the server sent to the network a deadline only while the launch screen holds (and Try again holds it again), voided by a visible page, a finished load, a redirect, an error, a certificate failure or a download; on the deadline, or at the launch screen's cap, it stops the load and opens the copy under the extended hold or shows the error screen. Verified by code review only: the sandbox has no Android SDK, so `MainActivity.kt` was not compiled here; `make android` runs in CI's Android job in the merge queue (it is skipped on pull requests)

## 2. Check

- [x] 2.1 `make openspec-validate`, `make docs` and `make docs-check`
