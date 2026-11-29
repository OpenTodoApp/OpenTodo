## 1. Android shell

- [x] 1.1 `AnswerWatch`, `LaunchHold.extend`, `ShellCache.whenUnanswered`/`copyUrl`/`retryUrl`: a ticket only under the launch screen, taken at the request and safe across threads; an answer or a newer page voids it; the extended hold covers the copy's load and is never revived once shown; without a copy the error screen follows; the copy never opens twice; a page the copy cannot serve opens the app's start; Try again opens the failed page, else the shown server page, else the start; verified by `AnswerWatchTest` in `./gradlew :app:testDebugUnitTest`
- [x] 1.2 `MainActivity` takes a ticket for a page of the server sent to the network only while the launch screen holds (Try again holds it again), voided by a file of the page, a visible page, a finished load, a redirect, an error, a certificate failure, a download or a rebuilt web view; on the 3 s deadline (re-checking the hold) or at the cap it stops the load and opens the copy under the extended hold or shows the error screen, and Try again opens the failed page. Verified by `./gradlew :app:testDebugUnitTest :app:lintDebug` with a local SDK (it compiles, 268 tests pass, lint reports no error) and code review; not run on a device. CI's Android job runs in the merge queue

## 2. Check

- [x] 2.1 `make openspec-validate`, `make docs` and `make docs-check`
