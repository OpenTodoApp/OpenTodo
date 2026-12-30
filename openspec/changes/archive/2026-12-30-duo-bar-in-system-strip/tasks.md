## 1. Frame

- [x] 1.1 The bar's strip is the side's safe area (at least the bar's own strip); the list's inset keeps only what the strip takes beyond the safe area — `FrameTests.testASideBarStandsInTheSystemsStrip`, `testASideBarKeepsItsStripWhereTheSafeAreaIsNarrow`
- [x] 1.2 The bar is centred across the strip, ignoring the horizontal safe area only while it is on the side — CI iOS build
- [x] 1.3 CI iOS build and tests green (run 52747159253)
- [x] 1.4 Before and after shots on the iPhone Duo simulator: tried (temporary workflow, run 52747401886), but on the iOS 27.2 simulator the app stays on the launch picture and never reaches the server, before and after alike, as in earlier store-shot runs; the layout is checked by the two FrameTests instead. A look on a real Duo goes to the device list in `mobile/AUDIT.md`.
