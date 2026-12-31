# Tasks

## 1. The bar in glass

- [x] 1.1 Bar, rail and add button in Liquid Glass from iOS 26, today's capsule before (`TabBar.swift`); verified by the iOS CI build on xcode-27.
- [x] 1.2 `FrameTests.testGlassOnlyFromIOS26`; verified by the iOS unit tests in CI.
- [ ] 1.5 The fade under the bar (D4); verified on the rented Mac's simulator with a long row under the bar, light and dark.
- [ ] 1.3 Screenshots light and dark from the iPhone walkthrough (`gh workflow run ios-walkthrough.yml --ref <branch>`), shown to the maintainer before merging.
- [ ] 1.4 Changelog fragment `changelog.d/Changed/ios-liquid-glass-bar.md`; `make check`.
