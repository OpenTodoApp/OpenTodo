## ADDED Requirements

### Requirement: Viewing images and PDFs on Android
In the Android shell, a file the web app saves whose type is an image other than SVG, or a PDF, SHALL open in the app on the phone that views that type instead of the save dialog. That app SHALL get read access to a copy of that one file in the app's cache and to nothing else, and nothing SHALL be written to Downloads or another shared folder. The shell SHALL delete the copy when the app is in front again, before it shows another file, and at app start. When no app on the phone views the type, the save dialog SHALL open as before. A file the server sends as `application/octet-stream`, and a file the user chose to Download, SHALL get the save dialog. For a file the web app holds on the device, it SHALL hand Download to a shell as `application/octet-stream`.

#### Scenario: A scanned PDF
- **WHEN** the user taps a PDF attached to a task in the Android app
- **THEN** the phone's PDF viewer shows it, and after the user comes back to OpenTodo no copy of it is left on the phone

#### Scenario: Keeping a photo
- **WHEN** the user taps the download button next to an attached photo
- **THEN** the save dialog opens and the photo is saved where the user chooses

#### Scenario: No viewer
- **WHEN** the phone has no app that views the attached image's type
- **THEN** the save dialog opens, as before

#### Scenario: An encrypted attachment
- **WHEN** the user opens an image attached to a task in an encrypted account
- **THEN** the app decrypts it on the phone and the viewer shows it, with the same clean-up
