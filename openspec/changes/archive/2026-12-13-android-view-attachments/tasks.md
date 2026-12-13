## 1. Android

- [x] 1.1 `FileSave.views`: images except SVG, and PDF (`FileSaveTest.imagesAndPdfsAreViewed`)
- [x] 1.2 `FileSaver` shows them through a `FileProvider` (`res/xml/file_paths.xml`, the manifest), falls back to the save dialog, and deletes the copy on return, at the next view and at start (CI compiles and lints the app)

## 2. Web

- [x] 2.1 Download of a held file in a shell goes as `application/octet-stream` (`npx vitest run src/lib/attachmentOpen.test.ts`)

## 3. Docs

- [x] 3.1 `docs/android-app.md` "Saving files", the changelog fragment
