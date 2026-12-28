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
`PUT /api/v1/supporter` SHALL accept a signed key from a browser session, check it on the server without any outbound request, and store it as an additive synced preference of that person through the op log. A key SHALL be valid for one account only. The server SHALL refuse a key that does not verify, or that was made for another account, on every way a preference can be written, sync and imports included; an empty value SHALL always be accepted. Adding the same key again SHALL change nothing. Adding needs the server; while offline the app SHALL say so and keep what was typed. The stored key and the member's choices SHALL be readable offline, removing the badge SHALL work offline, and with concurrent edits every device SHALL end with the same values, the later write winning. The key SHALL hold no name, email, amount or payment platform.

Errors:

| Error | When |
|---|---|
| 400 `supporter_key_invalid` | the key is malformed or its signature does not match |
| 400 `supporter_other_account` | the key was made for another account |
| 429 `rate_limited` | more than 30 keys in an hour |
| 401 `unauthorized` | the caller is not signed in |
| 403 `session_required` | the caller uses an API token |
| 403 `demo_restricted` | on a demo instance |

#### Scenario: A valid key
- **WHEN** a signed-in person sends a valid key for 2026
- **THEN** the answer is 200, and their stamp shows on every open device without a reload

#### Scenario: A mistyped key
- **WHEN** a person pastes a key with one character missing
- **THEN** the answer is 400 `supporter_key_invalid`, the field keeps the text, and the badge is unchanged

#### Scenario: Another account's key
- **WHEN** a person sends a valid key that was made for another account
- **THEN** the answer is 400 `supporter_other_account` and nothing is stored

#### Scenario: A forged key through sync
- **WHEN** a device pushes a `supporter` value whose signature does not match
- **THEN** that op is refused, the others of the push apply, and the device takes back the server's value

#### Scenario: Not signed in
- **WHEN** a caller without a session sends a key
- **THEN** the answer is 401 and nothing is stored

#### Scenario: Concurrent edits converge
- **WHEN** two offline devices pick different stamps and then sync
- **THEN** both show the one picked later

### Requirement: Getting the badge and coming back
Settings → About SHALL have, once Supporter badge is on, one button for paying and for those who already did, Support OpenTodo, that opens the supporter page, `badges.open-todo.app`, in a new tab, with this server's origin and the account's code in the address fragment only. The code SHALL reveal neither the person nor the server. An address of this server that carries a key in its fragment SHALL show the arrival, SHALL drop the fragment from the address, and SHALL add the key only when the person opens the letter. In a native shell Support OpenTodo and the key field SHALL be hidden, and a badge added elsewhere SHALL show.

#### Scenario: Back with a key
- **WHEN** a signed-in person follows the link back from the supporter page and opens the letter
- **THEN** the badge is added and the address no longer holds the key

#### Scenario: Closed without opening
- **WHEN** a person closes the envelope without opening it
- **THEN** no key is stored

#### Scenario: On the iPhone app
- **WHEN** a person without the badge opens Settings → About in the iPhone app
- **THEN** no Support OpenTodo and no key field are shown

### Requirement: Nothing by itself
OpenTodo SHALL NOT contact the badge service by itself: not the server, not the app, and not to look for a payment, a new year's stamp or whether the service is there. The stamps of every year SHALL come with OpenTodo's releases, and a key SHALL be checked without asking anyone. The app SHALL offer the service's page only to a person who switched Supporter badge on. It SHALL be off by default, be asked once on the setup's last step, where going on without it takes no extra press, and be changeable in Settings → About. The page SHALL open only on the person's press, in their browser, and until then its address SHALL NOT be a link, an image or a preload on any screen. While the choice is off, the Buy Me a Coffee and GitHub Sponsors links SHALL stay as they are.

#### Scenario: Never asked
- **WHEN** a person leaves the setup without touching Supporter badge and uses OpenTodo
- **THEN** no request, name lookup or link to the badge service comes from the app or from the server

#### Scenario: Switched on
- **WHEN** a person switches Supporter badge on
- **THEN** still nothing is sent to the service; Settings → About shows Support OpenTodo, and pressing it opens the page in a new tab

#### Scenario: Switched off again
- **WHEN** a person switches Supporter badge off in Settings → About
- **THEN** Support OpenTodo and the key field are gone and the two plain links are back

#### Scenario: A new year for a member
- **WHEN** a member opens the album in a new year
- **THEN** the new stamp is there without a request to the service

### Requirement: Finding the support
The supporter service SHALL sign a key only for a person whose support it has found, now or in the past, on GitHub Sponsors after a GitHub sign-in that asks for no permission, or on Buy Me a Coffee after they open a link sent to the email that paid; or for a person on the maintainer's list of helpers. A refunded coffee SHALL NOT count. When the support is not there yet the service SHALL wait for it for up to an hour, without another step from the person. When a platform does not answer it SHALL say so and keep trying, and SHALL NOT say that the person has not supported. An emailed link SHALL work once, for 30 minutes, and only on a press; the page SHALL answer the same for every email address. The service SHALL keep no list of supporters and SHALL log nothing that names a person. The page SHALL show the whole address a key goes to and SHALL wait for a press before opening it.

#### Scenario: Paying while the page waits
- **WHEN** a person signs in with GitHub, sponsors in the other tab and comes back
- **THEN** the page shows that the badge is ready, without another press

#### Scenario: A link used twice
- **WHEN** a person opens an emailed link that was already used
- **THEN** the page says so and gives no key

#### Scenario: Someone else's address
- **WHEN** a visitor types the email of a supporter, or one that never paid
- **THEN** the page says the same, and only the supporter's mailbox gets an email

#### Scenario: GitHub does not answer
- **WHEN** GitHub cannot be reached while the page waits
- **THEN** the page says that GitHub is not answering and keeps trying

### Requirement: A service that withstands abuse
The service SHALL limit requests per network, emails per recipient and in all, requests answered at once, and questions to each platform below that platform's quota. It SHALL keep every count and wait in bounded memory, SHALL store or log no visitor's address, and SHALL believe the address a proxy names only when nobody else can name it.

#### Scenario: A flood from one network
- **WHEN** one network, whatever addresses of it are used, sends more requests than its limit in a minute
- **THEN** the rest are refused until the minute ends, and visitors from other networks are served

#### Scenario: Using up a platform's quota
- **WHEN** someone signs in again and again, or sends many addresses at once
- **THEN** the platforms are asked no more often than the limits allow

### Requirement: Special stamps
A key MAY carry special stamps: `first` for a person who supported before the badge existed, and `helper` for one who helps without paying. They SHALL be in the album beside those of the years and can be chosen like them. A stamp that a version does not know SHALL be ignored.

#### Scenario: An early supporter
- **WHEN** a person who sponsored before the launch day adds their badge
- **THEN** their album also holds the First day stamp

### Requirement: The arrival and the letter
Adding a badge SHALL show an envelope with the stamp of the member's first year, postmarked with the day, and a button that opens the maintainer's letter, addressed to the person by name. It SHALL play once for each badge added. The letter SHALL be text that assistive technology reads. English SHALL be the original; another language SHALL be shown only when it is the app's language and the maintainer approved that translation. It SHALL end with buttons that reach the maintainer by email, on Discord and on Reddit; each is a plain link, and nothing is loaded from those sites. The letter SHALL open again from Settings → About. With reduced motion it SHALL appear without movement.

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
