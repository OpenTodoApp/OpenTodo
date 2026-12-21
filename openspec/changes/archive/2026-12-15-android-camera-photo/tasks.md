## 1. Android shell

- [x] 1.1 `FilePick.offersCamera` for inputs without types or with an image type, and `FilePick.answer` for the picked files or the photo; verified by `FilePickTest` (unit)
- [x] 1.2 The file chooser adds the camera app with a cache file through the app's file provider, deletes an unused file and clears the folder at start; verified by `FilePickTest.aPhotoTakenFromThePickerReachesThePage` (device), and the import still opens the file picker alone (`aPickedFileCanBeReadByThePage`)
- [x] 1.3 `docs/android-app.md` "Taking a photo" and `docs/ios-app.md` updated; `make docs` and `make docs-check`

## 2. Check

- [x] 2.1 CI's Android job green
