# Spec Delta

## ADDED Requirements

### Requirement: A photo from the camera on Android
When the page opens a file input that names no types, or names an image type or an image file extension, the Android shell SHALL open a chooser that offers the phone's camera app beside the apps that pick files, and SHALL hand the page the photo the camera app took as the picked file. The shell SHALL NOT declare or ask for the camera permission: the camera app SHALL write the photo to a file in the app's cache that it is given access to for that one photo. The shell SHALL delete that file when no photo was taken, and every such file at the next app start. A file input that names only other types SHALL open the file picker alone, as before. On a phone without a camera app the chooser SHALL offer the file pickers alone. The photo touches no task data until the page adds it, so it has no offline or convergence behaviour of its own.

#### Scenario: A photo attached to a task
- **WHEN** the user chooses **Attach → Choose files…** on a task in the Android app, picks the camera and takes a photo
- **THEN** the photo is added to the task as if it had been picked, and Android asked for no camera permission

#### Scenario: The camera closed without a photo
- **WHEN** the user picks the camera and backs out of it without taking a photo
- **THEN** nothing is added and no file is left in the app's cache

#### Scenario: An import
- **WHEN** the user chooses a file to import
- **THEN** Android's file picker opens without the camera, as before
