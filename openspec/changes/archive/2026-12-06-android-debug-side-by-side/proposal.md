# Proposal: Android debug side-by-side install

## Why
Installing a local debug APK of the Android shell currently collides with the signed release app (`app.opentodo`) on the same phone, forcing contributors and testers to uninstall their daily app.

## What changes
- Give the Android `debug` build type `applicationIdSuffix = ".debug"` and `versionNameSuffix = "-debug"` so `app.opentodo.debug` installs side by side with `app.opentodo`.
- Provide debug-only launcher label (`OpenTodo Debug`) and debug-scoped static shortcuts targeting `app.opentodo.debug`.

## Out of scope
- Any change to the signed `release` APK (`app.opentodo`), its reproducible build settings, or F-Droid metadata.

## Roadmap
- Developer experience for Android shell work (native-shells).
