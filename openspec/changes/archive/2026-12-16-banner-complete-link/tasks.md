## 1. The banner

- [x] 1.1 The server's and the worker's banner add `?complete` alone for a page opened with `complete` (shared vectors: `go test ./internal/httpapi -run AppBanner`, vitest `src/lib/appBanner.test.ts`, `src/swAppBanner.test.ts`)
- [x] 1.2 The iOS app loads `/task/<id>?complete` for such an address, `/?task=<id>` for any other (XCTest `AppModelTests.testABannerCompleteLinkAsksInTheWebApp`, the ci.yml iOS job)
- [x] 1.3 The iOS app page of the guide (`make docs-check`)

## 2. Check

- [x] 2.1 `npm test` and `npm run build` in web/, `go test ./...`, `make openspec-validate`, `make docs-check`
