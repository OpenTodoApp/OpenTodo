# supporting-member Specification

## ADDED Requirements

### Requirement: A thank-you that unlocks nothing
A person who has supported OpenTodo once, with any amount, one-off or monthly, SHALL be able to add a supporting member badge to their account, and it SHALL NOT expire. The badge SHALL add decoration only: no function, limit, theme or setting other than those of the decorations SHALL depend on it. A person without the badge SHALL NOT be shown the stamps, the album, the letter or the postcard, nor any locked or greyed-out part, and the app SHALL NOT remind anyone to pay.

#### Scenario: Not a member
- **WHEN** a person without the badge uses OpenTodo
- **THEN** nothing mentions supporting members outside Settings → About

#### Scenario: Support ended
- **WHEN** a member stops a monthly payment
- **THEN** their badge stays as it is

### Requirement: Adding the badge with a key
`PUT /api/v1/supporter` SHALL accept a signed key from a browser session, check it on the server without any outbound request, and store it as an additive synced preference of that person through the op log. Adding the same key again SHALL change nothing. Adding needs the server; while offline the app SHALL say so and keep what was typed. The stored key and the member's choices SHALL be readable offline, removing the badge SHALL work offline, and with concurrent edits every device SHALL end with the same values, the later write winning. The key SHALL hold no name, email, amount or payment platform.

Errors:

| Error | When |
|---|---|
| 400 `invalid_input` | the key is malformed or its signature does not match |
| 401 `unauthorized` | the caller is not signed in |
| 403 `session_required` | the caller uses an API token |
| 403 `demo_restricted` | on a demo instance |

#### Scenario: A valid key
- **WHEN** a signed-in person sends a valid key for 2026
- **THEN** the answer is 200, and their stamp shows on every open device without a reload

#### Scenario: A mistyped key
- **WHEN** a person pastes a key with one character missing
- **THEN** the answer is 400 `invalid_input`, the field keeps the text, and the badge is unchanged

#### Scenario: Not signed in
- **WHEN** a caller without a session sends a key
- **THEN** the answer is 401 and nothing is stored

#### Scenario: Concurrent edits converge
- **WHEN** two offline devices pick different stamps and then sync
- **THEN** both show the one picked later

### Requirement: Coming back from open-todo.app
Get my badge SHALL open the supporter page of open-todo.app in a new tab, with this server's origin in the address fragment only. An address of this server that carries a key in its fragment SHALL show the arrival, SHALL drop the fragment from the address, and SHALL add the key only when the person opens the letter. In a native shell the invitation to support, Get my badge and the key field SHALL be hidden, and a badge added elsewhere SHALL show.

#### Scenario: Back with a key
- **WHEN** a signed-in person follows the link back from open-todo.app and opens the letter
- **THEN** the badge is added and the address no longer holds the key

#### Scenario: Closed without opening
- **WHEN** a person closes the envelope without opening it
- **THEN** no key is stored

#### Scenario: On the iPhone app
- **WHEN** a person without the badge opens Settings → About in the iPhone app
- **THEN** no link to pay, no Get my badge and no key field are shown

### Requirement: The arrival and the letter
Adding a badge SHALL show an envelope with the stamp of the member's first year, postmarked with the day, and a button that opens the maintainer's letter, addressed to the person by name. It SHALL play once for each badge added. The letter SHALL be text that assistive technology reads. English SHALL be the original; another language SHALL be shown only when it is the app's language and the maintainer approved that translation. The letter SHALL open again from Settings → About. With reduced motion it SHALL appear without movement.

#### Scenario: Reading it again
- **WHEN** a member chooses Read letter in Settings → About, online or offline
- **THEN** the letter opens

#### Scenario: A language without a translation
- **WHEN** a member whose app is in a language without an approved translation opens the letter
- **THEN** the letter is in English

#### Scenario: Reduced motion
- **WHEN** a person who asked for reduced motion adds a badge
- **THEN** the envelope shows with its stamp and postmark in place, and nothing moves

### Requirement: The stamp and the album
A member SHALL have one stamp for each year from their first year to the current one for which this version has a drawing, without another payment. The chosen stamp, by default the newest, SHALL show at the end of the account row of the sidebar and open the album. The album SHALL let the member choose among their stamps with the keyboard, a pointer or touch, and each SHALL have a name. A switch SHALL hide the stamp beside the name.

#### Scenario: A new year
- **WHEN** a member since 2026 opens the album in 2027 on a version with the drawing of 2027
- **THEN** both stamps are there and either can be chosen

#### Scenario: Hidden
- **WHEN** a member turns off Stamp beside my name
- **THEN** the account row looks as it does without a badge, on every device after sync

### Requirement: The postcard
A member SHALL be able to open a thank-you postcard, turn it over, and save it as a PNG picture made on the device, without a request to any server.

#### Scenario: Saving offline
- **WHEN** a member saves the postcard while offline
- **THEN** a PNG with their name, stamp and postmark is saved

### Requirement: The postmark on a finished day
When Today is empty and the member completed at least one task that day, Today's empty view SHALL show a postmark with the date in place of its drawing, with the same sentence and actions. It SHALL be decorative and hidden from assistive technology. A switch SHALL turn it off.

#### Scenario: The last task
- **WHEN** a member completes the last task of Today
- **THEN** the postmark shows above "Nothing due today."

#### Scenario: Nothing was planned
- **WHEN** a member opens an empty Today and has completed nothing that day
- **THEN** the usual drawing shows
