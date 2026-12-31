## 1. Build

- [x] 1.1 Frame: a plain press of the bar starts the history over on its place's `navigated` (NavStack.startOver, startsOver, WebView.clearHistory); verified by `NavStackTest.aPlaceOfTheBarStartsTheHistoryOver` and `onlyAPlainPressOfTheBarStartsOver`
- [x] 1.2 Page: Back leaving from the first screen goes to the start view; verified by `phoneDrawer.test.tsx` "the first Back opens the drawer…"
- [ ] 1.3 Android emulator CI green (dispatched `ci.yml` on the branch)
- [ ] 1.4 @person Try it on an Android phone. Expect: after opening tasks and tapping Today between them, Back from a task goes to Today, then the sidebar opens, then the app leaves; opened again, it shows the start view.
