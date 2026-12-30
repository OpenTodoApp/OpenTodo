## 1. Frame

- [x] 1.1 The bar's strip is the side's safe area (at least the bar's own strip); the list's inset keeps only what the strip takes beyond the safe area — `FrameTests.testASideBarStandsInTheSystemsStrip`, `testASideBarKeepsItsStripWhereTheSafeAreaIsNarrow`
- [x] 1.2 The bar is centred across the strip, ignoring the horizontal safe area only while it is on the side — CI iOS build
- [ ] 1.3 CI iOS build and tests green (dispatch after the 1.34.0 release, the Mac runners are kept for it)
- [ ] 1.4 @person On an iPhone Duo with a TestFlight build, closed (outer display)
  - Turn Native screens on, open Projects and Today.
  - Expect: the list reaches close to the right edge; the tabs and Add stand under the time and battery, in the same column.
