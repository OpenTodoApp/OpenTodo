## ADDED Requirements

### Requirement: Background picture per device
Settings → Appearance SHALL offer a Background picture row. The person SHALL be able to choose a picture file, change it and remove it, and with a picture kept choose Off, Veil or Header; without one the mode SHALL be Off. The picture SHALL be redrawn on the device as a JPEG of at most 1600 px on its longest side, kept in device storage, and SHALL NOT be synced, uploaded, exported or requested from any server. A file that is not a raster picture, an SVG, or a file over 15 MB SHALL be refused with a message and change nothing; a picture device storage refuses SHALL leave the kept one as it was. The picture's strength SHALL be fixed.

#### Scenario: Choosing the first picture
- **WHEN** the person chooses a JPEG in the Background picture row with no picture kept
- **THEN** the picture is kept on the device and the mode is Header

#### Scenario: Veil
- **WHEN** the mode is Veil
- **THEN** the picture is shown blurred behind the whole app under a veil of the theme's colours, and a drawer keeps its solid surface

#### Scenario: Header
- **WHEN** the mode is Header
- **THEN** the head of Today and Upcoming shows the picture under a dark scrim with its text in white, and no other page shows it

#### Scenario: A file that is not a picture
- **WHEN** the person chooses a text file or an SVG
- **THEN** the row shows a message, and the kept picture and the mode stay as they were

#### Scenario: Removing the picture
- **WHEN** the person removes the picture
- **THEN** it is deleted from the device and the mode is Off
