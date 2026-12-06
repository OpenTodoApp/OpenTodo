## Why

In the iPhone app the top and bottom edges of the phone screens do not meet the phone the way the rest of iOS does (#2259). At the top, a flat strip covers the status bar, so the light behind a list's title starts below the clock with a visible seam. At the bottom, the tab bar and the add button float about 20 pt higher than a native iOS 27 tab bar on the same phone, with a gap under them.

Both come from rules written for the installed web app in Safari: the strip keeps Safari from blurring the page under the status bar (#999), and the tab bar keeps 8 px above the safe area (phone-modern-look D1). The iPhone app shows the page in its own web view, where neither reason holds.

## What Changes

- In the iPhone app, the strip over the status bar no longer covers the page: the light at the top of a list runs up under the clock and the status icons, and the phone header's frosted bar still covers the status bar once the list scrolls. The installed web app in Safari keeps the strip.
- In the iPhone app, the tab bar and the add button sit at the distance from the bottom edge that the system's own floating tab bar keeps, instead of 8 px above the safe area. Browsers and the installed web app keep 8 px.
- No new bridge capability, setting or dependency. A browser, the installed web app and the Android app look as they do today.

Evidence on an iPhone 18 Pro simulator (iOS 27): screenshots of Inbox and a project before the change, Inbox with the strip made transparent by hand (the seam is gone), and the Files app's tab bar next to ours. They will be attached to the draft pull request.

## Out of scope

- The Android app: it pads its web view by the system bars (`MainActivity`), so the page never runs under its status bar and its tab bar already sits above the navigation bar.
- The tab bar's look (the tabs' padding, the pill's shape, the bar's width beside the add button). It is a design question with a constraint of its own, tab names that fit in every language (#2213), and belongs with the native tab bar discussion (#1711).
- The installed web app in Safari, whose strip stays for #999, and the safe-area check that requires it there.
- A native tab bar in place of the web one (#1711, needs design). If it lands, this change's tab bar rule still covers the web bar it keeps as a fallback.

ROADMAP: advances `mobile-native-feel` (the phone apps made to feel native) and `ios-shell`. It is not one of `mobile-native-feel`'s listed steps; it follows that plan's rules: web layer first, an unchanged experience where the change does not apply, and rows in the device check list.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: a new requirement that the page meets the iOS status bar edge to edge, without the strip the installed web app needs.
- `app-shell`: "Phone navigation" names where the tab bar sits in the iPhone app.

## Impact

- Web: `web/index.html` and `web/src/index.css` (the status bar's backdrop), `web/src/app/phoneFrame.tsx` (`TAB_BAR_FRAME` and the add button's offset), and the place the app learns it runs in a shell (`web/src/lib/shell.ts`).
- iOS shell: none expected; the page already runs under the status bar (`contentInsetAdjustmentBehavior = .never`).
- Tests: vitest for the shell-only rules; the safe-area check is unchanged and must still pass.
- No op, data model, API or environment change. Nothing **BREAKING**.
