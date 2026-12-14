## Why

Someone holding an unlocked phone can open OpenTodo and read every task. Today the Android app's fingerprint unlock only exists for an end-to-end encrypted account, where it unlocks the account key (#2762).

## What Changes

- A per-phone **App lock** switch in Settings → Account → Security, shown only in the Android app on a phone with a screen lock, off by default.
- With it on, the app covers its screen and shows the system prompt (fingerprint, face, or the phone's PIN, pattern or password) when it opens and when it comes back after a minute or more away. A cancelled prompt leaves the cover with one **Unlock OpenTodo** button.
- Turning it on asks once first, so nobody turns on a lock they cannot answer.
- With the lock on, Android 13 and later show no picture of the app among recent apps.
- New bridge capability `app-lock` with the method `appLock(state?)`, answering `on` or `off`.

Out of scope: a configurable delay (fixed at one minute), the iPhone app, locking widgets, notifications or the alarm screen, and encrypting anything.

Roadmap: none; a small addition to `native-shells`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `native-shells`: the Android shell's app lock.

## Impact

- Android: `AppLock.kt` (the rules), `MainActivity.kt` (the cover, the prompt, recent apps), `Bridge.kt` (capability and method), `Prefs.kt` (the switch), `activity_main.xml` (the cover). Uses `androidx.biometric`, already a dependency.
- Contract: `app-lock` added to `ShellCapability`; fixture `app-lock.json`.
- Web: `AppLockSettings.tsx`, the copy, the settings index, two new strings in every catalog. Settings is loaded with its page; the entry bundle does not change.
- No server change, no op field, no synced setting.
