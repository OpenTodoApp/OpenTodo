## ADDED Requirements

### Requirement: Own export with content written on the device
On an account with end-to-end encryption, importing an OpenTodo JSON export (`"format":"opentodo-export"`) SHALL send the server no plaintext content. Before the preview and before the import, the device SHALL read the file and remove every content value from what it uploads: the value of every content field of every row that is not null, empty or an envelope, whatever its shape (coordinates made only of numbers, such as a task's location or a place's coordinates, included); every custom field value (`fields.<id>`) other than a number, a checkbox, null, empty or an envelope; every pending append that is not an envelope; every row of a routine, an attachment or a guest reply; and every top-level key that is not part of the export's structure (a template marker keeps only its day). A custom field container that is not an object, or an appends container that is not a list, SHALL be left out whole, and an append SHALL be uploaded only as its id and envelope. Values that are already ciphertext envelopes, empty or null, and values that are not content (ids, dates, flags, structure, workspace and theme names) SHALL be uploaded as they are. Whether the account encrypts SHALL be read from the device when the file is uploaded. The request SHALL carry the option `content` set to `device`.

With `content: "device"` the server SHALL refuse any format other than the own export with 400 `invalid_input`; SHALL drop any content value that is neither empty, null nor an envelope (a custom field's number or checkbox aside), whatever its shape, so it never enters an operation, a row title, an error or a log; SHALL skip routines, attachments and guest replies with a reason, counted in the preview and the job; SHALL report an item that already exists as updated under `existing: "overwrite"` even when none of its uploaded fields differ, so the device can compare its content; and SHALL otherwise plan and write the job as for any own export.

When the job is no longer running, the device SHALL read the job's items and write the content values it kept from the file through its normal write path, so each value is sealed at upload with its own operation's timestamp. It SHALL write a value only when the item's entity is the row's kind and its entity id is the id the file names, the device's row is in the person's own scope (never a shared project, whatever memberships the server sends), and either the job created the item and the field is still empty there, or the job updated it and this device itself sent `existing: "overwrite"` (the server's report of the option is not trusted). Any other value SHALL not be written and SHALL be counted. A value the device wrote SHALL leave the device only as ciphertext: if its item is no longer in the person's own scope when it is uploaded, it SHALL not be sent. For an updated item it SHALL write only values that differ from the ones it holds. It SHALL write an item's values only once it holds the item's row from sync, so the item's project decides as usual whether the value is sealed (a shared project stays plaintext for every member). The values SHALL be kept on the device before the import request is sent, under a random token, new for every start attempt, that the request carries as the option `clientToken`, stored with the job; a device SHALL find its job again only by that token, and a retry SHALL keep the records of earlier attempts. Until every kept value is written or counted, they SHALL wait there, survive a reload (also one before the request answered) and be written when the person comes back to the Import screen, by one screen or tab at a time; the screen SHALL say that the text is still being written and SHALL look again for rows that have not arrived with growing pauses of at most half a minute. A value the device cannot write (larger than the encrypted field limit) SHALL be counted. When the job is undone, the device SHALL discard the values it has not written. On an account without encryption, and for every other format, the import SHALL be unchanged.

Offline, the content phase waits like any import; its writes are ordinary operations, queued while offline and converging under last-writer-wins like any edit.

#### Scenario: The server receives no content
- **WHEN** an unlocked device of an encrypted account previews and imports a readable JSON export with the task "Dentist", its note "Bring the X-rays", a custom text value and a comment
- **THEN** neither upload contains any of those texts, and no operation the server stores for the job carries one

#### Scenario: Content arrives sealed
- **WHEN** that job finishes and the device has synced its rows
- **THEN** the device writes the title, the note, the custom value and the comment body, each uploaded as a ciphertext envelope bound to its entity, id and field, and every device of the account shows "Dentist"

#### Scenario: Left out and counted
- **WHEN** the file holds 2 routines, 3 attachments and 1 guest reply
- **THEN** the preview lists them as skipped with their reasons, and none is created

#### Scenario: Coordinates only
- **WHEN** the file holds a place whose coordinates are `{"lat":45.46,"lon":9.19}` and a task whose location has only coordinates
- **THEN** neither is uploaded, and both arrive as ciphertext written by the device

#### Scenario: A server that lures the text
- **WHEN** the server lists an item as updated for a job the device did not send with overwrite (even when the server reports overwrite), lists again as created an item whose title the person has since edited, or sends a membership that makes the file's own project shared, also for an overwrite
- **THEN** the device writes nothing to it, the edited title stays, and the values are counted

#### Scenario: A membership before the upload
- **WHEN** the server sends a membership for the file's project after the device wrote the content but before it uploaded it
- **THEN** none of that content is uploaded, and no uploaded value of the import is plaintext

#### Scenario: Content the server did not choose
- **WHEN** the server's item list names an entity id the file does not name for that row, or an item the job only skipped
- **THEN** the device writes nothing to it and counts the value

#### Scenario: Interrupted content phase
- **WHEN** the page is reloaded after the job finished but before the device wrote the content
- **THEN** the Import screen says the text is still being written and writes it, and every value is written once

#### Scenario: Failed job
- **WHEN** a job ends `failed` after writing part of the file
- **THEN** the device writes the content of the items the job wrote, counts the rest, and undo removes what was written

#### Scenario: Undo
- **WHEN** a person undoes a finished job whose content the device wrote
- **THEN** the items it created, content included, are in the Trash on every device, and a device that had not written the content yet discards it

#### Scenario: Plain account unchanged
- **WHEN** an account without encryption imports the same file
- **THEN** the upload is the file as chosen, no `content` option is sent, and the server writes the titles as before

#### Scenario: Wrong format with device content
- **WHEN** a request with `content: "device"` uploads a CSV file
- **THEN** the response is 400 `invalid_input` and no job is created

### Requirement: Import job items
`GET /api/v1/import/jobs/{id}/items` SHALL return the items the job wrote, one per entity, as `{items: [{sourceId, entity, entityId, action}]}` with action `created` or `updated`. Only the job's owner SHALL read them. The response carries ids and kinds only, never content. It reads stored records and works whatever the job's status.

#### Scenario: The owner reads the map
- **WHEN** the owner of a finished own-export job with 3 tasks and 1 project reads its items
- **THEN** the response lists 4 items with their source ids, kinds, entity ids and `created`

#### Scenario: Another account's job
- **WHEN** another account reads the items of that job
- **THEN** the response is 404 `not_found`

#### Scenario: Signed out
- **WHEN** the route is requested without credentials
- **THEN** the response is 401 `unauthorized`
