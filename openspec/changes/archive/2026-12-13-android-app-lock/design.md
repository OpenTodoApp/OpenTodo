## Context

The Android shell already uses `androidx.biometric` (1.1.0, Apache-2.0) for the encrypted account's key (native-shells D7). The web app's Settings shows the shell's per-phone switches through the bridge, like the quick-add notification.

## Decisions

- **D1. The shell owns the switch.** It lives in the app's private settings, never synced: a lock protects this phone. The web app reads and sets it with `appLock()`, `appLock('on')` and `appLock('off')`, which answer the state after the call. Turning it on first shows the prompt, and stays off when the prompt fails. The capability is listed only by the visible app on a phone with a PIN, pattern or password (`KeyguardManager.isDeviceSecure`), because the prompt falls back to it. Rejected: a synced preference (another phone may have no fingerprint or screen lock).
- **D2. When it locks.** At the first start of the process, and on return after 60 seconds or more away (`elapsedRealtime`, so a clock change does not matter). Shorter absences such as a glance at another app, the file picker, the share sheet or a rotation do not lock. The cover is set in `onStart`, before the first frame, and sits above the page and the native frame. Back leaves the app while it shows, and screen readers skip what is under it. A cancelled prompt leaves the cover with one button that asks again. If the screen lock was removed after the lock was turned on, the cover goes without a prompt, so the user is never locked out. Rejected: a configurable delay (the issue asks for one, but one minute fits the bar of one switch and no options).
- **D3. Screen only.** Reminders, notifications and their actions, the alarm screen, widgets and background runs work as before. Nothing is encrypted by the lock. An encrypted account keeps its own unlock.
- **D4. Recent apps.** On Android 13+ `setRecentsScreenshotEnabled(false)` while the lock is on hides the app's picture in recent apps, and screenshots stay allowed. Older versions keep the picture. Rejected: `FLAG_SECURE`, which would also block screenshots and screen sharing.
- **D5. Prompt.** `BiometricPrompt` with `BIOMETRIC_WEAK | DEVICE_CREDENTIAL`, supported from Android 8 by androidx.biometric. No crypto object: the prompt gates the screen and unwraps no key.

## Risks

- A person who removes the phone's screen lock disables the app lock. This is by design (D2).
- The lock is a privacy screen, not protection against someone with developer access to the phone.
