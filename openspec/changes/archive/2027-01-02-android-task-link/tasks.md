## 1. Android

- [x] 1.1 Test origin matching, malformed addresses, path boundaries and query filtering.
- [x] 1.2 Register the separate filter and handle cold and warm opens through foreground navigation.

## 2. Browser

- [x] 2.1 Test the canonical task argument, Android-only visibility, dismissal and cached navigation.
- [x] 2.2 Offer the localized action on task pages, at sign-in and with the completion question.

## 3. Verification

- [x] 3.1 Check the browser handoff on Android 12 and a current Android release, including a nonstandard port, wrong origin, absent app and completion cancellation.
- [x] 3.2 Check offline, sign-in, lock and unavailable tasks. Run the native and web checks and review the public intent boundary.
- [x] 3.3 Document the browser-first handoff and capture the change at both widths in light and dark.
- [x] 3.4 Verify that a locked handoff waits for unlock and a second task replaces an unanswered question.
- [x] 3.5 Check that a web app update and the task action both remain usable on a phone.
- [x] 3.6 Verify the task controls remain accessible and dismissal preserves the page and its edits.
