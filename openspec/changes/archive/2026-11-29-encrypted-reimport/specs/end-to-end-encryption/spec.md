## MODIFIED Requirements

### Requirement: Readable copy without plaintext on the server
An unlocked device SHALL be able to make a readable copy of the account's content (OpenSpec `readable-export`) without the server receiving plaintext: the device SHALL only read what the server already serves, add no route that returns plaintext, upload nothing and write no operation while it builds the file. Content SHALL come from the device's local data, decrypted and checked against its stamp when it arrived, never from a reader that only checks authenticity. The server's own export SHALL stay ciphertext with the wrapped key record. Importing a readable copy (an OpenTodo JSON export) into an encrypted account SHALL send the server only its structure; the device SHALL write the content from the file itself through its normal write path (`data-import`, "Own export with content written on the device"), so no plaintext content reaches the server and no device seals text the server chose. Other formats, and the ZIP export, SHALL be documented as still sending their text to the server in plaintext before a device encrypts it again.

#### Scenario: The server receives nothing readable
- **WHEN** an unlocked device builds the readable JSON and both CSV files of an encrypted account
- **THEN** its only request is `GET /api/v1/export`, no request carries a body, and the outbox holds no new operation

#### Scenario: Server export unchanged
- **WHEN** the same account downloads the export from the server afterwards
- **THEN** it still holds ciphertext content and the wrapped key record

#### Scenario: Re-importing a readable copy
- **WHEN** an unlocked device of an encrypted account imports its readable JSON
- **THEN** the server receives and stores no plaintext content, and the content arrives as ciphertext written by that device

#### Scenario: Reading about re-import
- **WHEN** a person reads the end-to-end encryption page's section on exports
- **THEN** it says that a readable JSON is imported with its text encrypted on the device, and that other formats still send their text to the server in plaintext
