## ADDED Requirements

### Requirement: Android debug builds install side by side with the release app
The Android `debug` build type SHALL use the `.debug` application ID suffix (`app.opentodo.debug`) and a distinct launcher label (`OpenTodo Debug`) so contributors can install and test debug builds alongside the signed `app.opentodo` release app without affecting offline data or sync state of the release app.

#### Scenario: Installing a debug APK on a phone with the release app
- **WHEN** a contributor installs the `debug` APK on a device that already has `app.opentodo` installed
- **THEN** Android installs `app.opentodo.debug` alongside `app.opentodo` with its own isolated storage and launcher icon, leaving the release app's offline tasks and sync state untouched

#### Scenario: Release APK remains unchanged
- **WHEN** the `release` APK is built
- **THEN** its application ID remains `app.opentodo`, with `vcsInfo.include = false` and no debug overrides bundled
