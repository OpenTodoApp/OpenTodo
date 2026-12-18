# Spec Delta

## Purpose

Lets a person put a picture of their own behind the sidebar and the page on one device, at a low opacity.

## ADDED Requirements

### Requirement: Background picture per device
Settings → Appearance SHALL offer a Background picture row. The person SHALL be able to choose a picture file from the device, replace it and remove it. The picture SHALL be scaled down on the device, kept in device storage, and SHALL NOT be synced, uploaded or requested from any server. A file that is not a raster picture, or is larger than 15 MB, SHALL be refused with a message and change nothing.

#### Scenario: Choosing a picture
- **WHEN** the person chooses a JPEG in the Background picture row
- **THEN** the picture is stored on the device and shown behind the sidebar and the page at the default opacity

#### Scenario: A file that is not a picture
- **WHEN** the person chooses a text file or an SVG
- **THEN** the row shows a message, and the stored picture and the mode stay as they were

#### Scenario: Removing the picture
- **WHEN** the person removes the picture
- **THEN** it is deleted from the device and the mode is Off

### Requirement: Two layouts and an opacity
With a picture chosen the person SHALL be able to pick Off, Whole screen or Sidebar and page. Whole screen SHALL show one picture behind the sidebar and the page together. Sidebar and page SHALL fill the sidebar and the page with the picture each on its own. The person SHALL be able to set the opacity from 5 to 50 percent; a stored value outside that range SHALL read as the nearest end, and a missing one as 20.

#### Scenario: Whole screen
- **WHEN** the mode is Whole screen at 5 to 50 percent
- **THEN** the sidebar and the page show one continuous picture at that opacity under a veil of the app's own colours

#### Scenario: Sidebar and page
- **WHEN** the mode is Sidebar and page
- **THEN** the sidebar and the page each show the picture filled to their own size

#### Scenario: Opacity out of range
- **WHEN** the stored opacity is 90
- **THEN** the picture is shown at 50 percent

### Requirement: Phone layout and the task panel stay plain
The background picture SHALL be drawn only from 768 px up, and SHALL NOT be drawn behind the task detail panel, dialogs or menus.

#### Scenario: A phone-sized window
- **WHEN** the window is narrower than 768 px with a picture on
- **THEN** the layout is the plain phone layout
