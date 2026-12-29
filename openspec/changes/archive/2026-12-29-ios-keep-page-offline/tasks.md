## 1. iPhone shell

- [x] 1.1 `keepsPage`: a navigation that fails offline or is cancelled while a page of the server shows leaves it in place; `load()` counts the page as replaced. Verified by `OfflineStartTests.testAFailedReloadKeepsThePage` in `make ios` (CI's iOS job)
- [x] 1.2 The pull to refresh and `open(path:)` arm the deadline while a page of the server shows and the cache holds a copy; at the deadline the load stops and the page stays. Verified by code review and the unit test of 1.1
- [ ] 1.3 On an iPhone (built with Xcode): open the app on a server reached over Tailscale, switch the server off, then (a) pull to refresh on an older server's web app: within about 3 s the refresh control ends and Today stays; (b) open a task from a reminder or a widget: Today stays; (c) relaunch: the cached Today, as before. Observable on the device Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).

## 2. Check

- [x] 2.1 `make openspec-validate`, `make docs` and `make docs-check`
