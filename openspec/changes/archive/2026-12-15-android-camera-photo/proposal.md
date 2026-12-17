# Proposal

## Why

In Chrome on Android, a file input offers the camera beside the files, and the iPhone app does the same. The Android app opens Android's file picker alone, so a photo of a receipt or a whiteboard has to be taken in the camera app first and then found again in the picker (GitHub issue 2775).

## What Changes

- **The camera beside the files.** When the page opens a file input that takes any file (a task's or a note's attachments) or an image (a note's image, the assistant's photo, a profile picture), the Android app opens a chooser that offers the phone's camera app beside the file pickers. The photo it takes reaches the page as a picked file.
- **No camera permission.** The camera app takes the photo and writes it to a file in the app's cache that only it is allowed to write; the app declares and asks for no camera permission. The file is deleted at the next app start, or at once when no photo was taken.
- Inputs that name only other types (an import, a theme) open the file picker alone, as before.

Out of scope: placing the photo straight into a task's notes, video, the iPhone app (which already offers the camera), and the web app itself. Advances the ROADMAP's native shells item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: the Android app offers the camera in the file picker.

## Impact

- `mobile/android/app/src/main/java/app/opentodo/FilePick.kt` (`offersCamera`, `answer`), `MainActivity.kt` (the chooser), `FileSaver.kt` (the photos' folder, cleared at start), `res/xml/file_paths.xml`.
- `mobile/android/app/src/test/java/app/opentodo/FilePickTest.kt`, `src/androidTest/java/app/opentodo/FilePickTest.kt`.
- `docs/android-app.md`, `docs/ios-app.md`.
- No server, web, bridge, permission or op change.
