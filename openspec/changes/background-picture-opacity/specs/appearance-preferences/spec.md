## MODIFIED Requirements

### Requirement: Background picture per device
Settings → Appearance SHALL offer a Background picture row. The person SHALL be able to choose a picture file or one of the pictures that come with OpenTodo, change it and remove it, and with a picture kept choose Off, Veil or Header; without one the mode SHALL be Off. The picture SHALL be redrawn on the device as a JPEG of at most 1600 px on its longest side, kept in device storage, and SHALL NOT be synced, uploaded or exported; a picture that comes with OpenTodo SHALL be fetched only from the person's own server, and no picture SHALL be requested from anywhere else. A file that is not a raster picture, an SVG, or a file over 15 MB SHALL be refused with a message and change nothing; a picture device storage refuses SHALL leave the kept one as it was. Under Veil the person SHALL be able to set the strength of the picture, from 0 to 100 per cent in steps of 5, 30 per cent by default; the strength SHALL be kept on the device, SHALL NOT be synced, and SHALL NOT change Header.

#### Scenario: Choosing the first picture
- **WHEN** the person chooses a JPEG in the Background picture row with no picture kept
- **THEN** the picture is kept on the device and the mode is Header

#### Scenario: Veil
- **WHEN** the mode is Veil
- **THEN** the picture is shown blurred behind the whole app under a veil of the theme's colours, and a drawer keeps its solid surface

#### Scenario: Changing the strength under Veil
- **WHEN** the mode is Veil and the person moves the Strength slider to 60
- **THEN** the picture shows at 60 per cent, the value is kept on the device, and the slider reads 60 per cent

#### Scenario: The strength is shown only under Veil
- **WHEN** the mode is Header or Off
- **THEN** the Strength slider is not shown, and Header is drawn with its fixed scrim

#### Scenario: Header
- **WHEN** the mode is Header
- **THEN** the head of Today and Upcoming shows the picture under a dark scrim with its text in white, and no other page shows it

#### Scenario: A file that is not a picture
- **WHEN** the person chooses a text file or an SVG
- **THEN** the row shows a message, and the kept picture and the mode stay as they were

#### Scenario: Removing the picture
- **WHEN** the person removes the picture
- **THEN** it is deleted from the device and the mode is Off

#### Scenario: Choosing a picture that comes with OpenTodo
- **WHEN** the person taps the Dunes tile with no picture kept
- **THEN** the picture is fetched from their server, redrawn and kept on the device, its tile is marked, and the mode is Header

#### Scenario: A picture that cannot be fetched
- **WHEN** the person taps a tile while the server cannot be reached
- **THEN** the row says the picture could not be loaded, and the kept picture and the mode stay as they were

#### Scenario: Back to one's own
- **WHEN** a picture that comes with OpenTodo is kept and the person chooses a file of their own
- **THEN** the file replaces it and the tile for one's own picture is marked
