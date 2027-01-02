## 1. Frame

- [x] 1.1 A loaded page silent on the channel for 10 s makes the frame step aside; it comes back when the page speaks, and a new page is trusted until its own wait — `FrameTests.testAPageSilentOnTheChannelLetsTheWebAppServeAlone`, `testAPageThatSpokeKeepsTheFrame`, `testANewPageIsTrustedUntilItsOwnWaitEnds`
- [x] 1.2 CI iOS build and tests green (run 53214376395)
- [ ] 1.3 @person On the iPhone Duo of the tester who reported it, once the release is out
  - Open OpenTodo on the closed Duo and move between Inbox, Today and Projects
  - Swipe back from the left edge a few times
  Expect: either the native screens work (bar under the clock), or the app's own bar stays at the bottom and Back and the screens no longer jump
