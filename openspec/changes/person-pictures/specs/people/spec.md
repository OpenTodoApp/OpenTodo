## ADDED Requirements

### Requirement: Pictures of a person
The user SHALL be able to give a person a photo of their face and a picture for the top of their page, from the form that edits the person, and change or remove each of them; a person without a photo keeps their colour and initials, and without a top picture the top of their page keeps their colour. The photo SHALL be drawn wherever the person's face is drawn. The device SHALL shrink a picture and drop its metadata before it is stored; the server SHALL accept only an empty value, a JPEG or WebP data URL or ciphertext, of at most 64 KiB. The pictures SHALL work offline, sync to the author's devices only, converge per picture by last-writer-wins, be encrypted under end-to-end encryption, be in the JSON export, be kept by a merge when the person kept has none, and SHALL never be sent to AI apps.

#### Scenario: Add a photo offline
- **WHEN** Ada, offline, gives Marta a photo from her phone and reconnects
- **THEN** Marta's face in the People list, in Today and on her page is the photo, on Ada's other devices too

#### Scenario: Remove the picture on top
- **WHEN** Ada removes the picture on top of Marta's page
- **THEN** the top of the page is Marta's colour again

#### Scenario: Two devices
- **WHEN** Ada changes Marta's photo on her laptop while her phone, offline, changes Marta's top picture
- **THEN** once both have synced Marta has the laptop's photo and the phone's top picture

#### Scenario: Encrypted account
- **WHEN** an account with end-to-end encryption gives a person a photo
- **THEN** the server stores only ciphertext of the photo

#### Scenario: Not a picture
- **WHEN** a client writes an SVG, a web address or more than 64 KiB as a person's photo
- **THEN** the server refuses the op

#### Scenario: AI apps
- **WHEN** an AI app reads Marta through the People tools
- **THEN** it gets no picture
