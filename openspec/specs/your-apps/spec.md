# your-apps Specification

## Purpose
Moving between the apps of the OpenTodo family: one list per person, kept in OpenTodo, that each app reads and adds itself to, and the row of icons every app draws from it.

## Requirements

### Requirement: One list of a person's apps
Each person SHALL have one list of the apps of the OpenTodo family they use, kept in OpenTodo as an additive synced preference and empty by default. An entry SHALL name an app and an address, and SHALL record which token added it, if one did, and whether the person removed it. An address SHALL be `http` or `https`, without credentials, query or fragment, and at most 500 characters; the list SHALL hold at most 12 entries. Clients SHALL ignore an entry whose app they do not know or whose address breaks these rules, and SHALL keep it when they write the list. The list SHALL be readable and editable offline; edits SHALL sync later, and with concurrent edits every device SHALL end with the same list, the later write winning. The list SHALL be part of the export, an import SHALL NOT bring it back, and the server SHALL NOT request any address in it.

#### Scenario: Another device
- **WHEN** a person adds Read's address on a laptop
- **THEN** Read's icon is in the sidebar there at once and on their other devices after sync

#### Scenario: An app this version does not know
- **WHEN** a device receives a list with an entry for the app `people`, which its version does not know, and the person then removes Read
- **THEN** no icon is drawn for `people`, and the list the device writes still holds that entry

#### Scenario: A dangerous address
- **WHEN** the synced list holds an entry with the address `javascript:alert(1)`
- **THEN** no link is drawn for it

#### Scenario: An export from someone else
- **WHEN** a person imports an OpenTodo export whose preferences hold a list of apps
- **THEN** their own list is unchanged

#### Scenario: Concurrent edits converge
- **WHEN** two devices change the list while offline and then sync
- **THEN** both show the same list, the one written later

### Requirement: Apps read the list and add themselves
`GET /api/v1/apps` SHALL answer a signed-in caller with the person's apps, leaving out removed ones, and with OpenTodo itself first when the server's public address is configured. `PUT /api/v1/apps/self` with an app and an address SHALL add the calling token's entry, or update it when the token already has one or when an entry has the same app and address; it SHALL leave a removed entry removed, and repeating it SHALL change nothing. `DELETE /api/v1/apps/self` SHALL remove the calling token's entry, and SHALL succeed when there is none. All three SHALL accept a token limited to workspaces. The two writes SHALL change nothing else in the person's preferences, SHALL go through the op log, and SHALL reach the person's open devices without a reload. Revoking a token SHALL drop the entry it added, unless the person removed that entry.

Errors:

| Error | When |
|---|---|
| 400 `invalid_input` | the app id or the address breaks the rules, or the list is full |
| 401 `unauthorized` | the caller is not signed in |
| 403 `insufficient_scope` | a `read` or `agent` token calls one of the two writes |
| 403 `token_required` | a browser session calls one of the two writes |
| 403 `demo_restricted` | one of the two writes on a demo instance |

#### Scenario: Family adds itself
- **WHEN** Family, with a `full` token limited to the workspace Home, puts its address
- **THEN** the answer is 200, Family's icon appears in the person's open OpenTodo without a reload, and no other preference has changed

#### Scenario: The same address again
- **WHEN** Read puts the same address the next day
- **THEN** the answer is 200 and no operation is written

#### Scenario: A new address
- **WHEN** Read's address changes and Read puts the new one with the same token
- **THEN** the list holds the new address in place of the old one

#### Scenario: Not signed in
- **WHEN** a caller without a session or token requests `GET /api/v1/apps`
- **THEN** the answer is 401 and names no app

#### Scenario: An assistant cannot place a link
- **WHEN** an `agent` token puts an address
- **THEN** the answer is 403 `insufficient_scope` and the list is unchanged

#### Scenario: Not a web address
- **WHEN** a token puts the address `ftp://read.example.com`
- **THEN** the answer is 400 `invalid_input` and the list is unchanged

#### Scenario: Disconnected
- **WHEN** a person revokes the token that Read uses
- **THEN** Read's icon leaves the sidebar on their devices after sync

### Requirement: Your apps at the foot of the sidebar
The sidebar's footer SHALL show the person's other apps as a row of icons above the account row, each the app's own mark, without its name beside it. Each icon SHALL be a link to the app's address, in the same tab, with the app's full name as its tooltip and accessible name; when two entries are the same app, both SHALL add the host. The icons SHALL form a navigation landmark named "Your apps", SHALL be reachable with the keyboard, and SHALL be at least 32 px high with a fine pointer and 44 by 44 CSS pixels with a coarse one. Their order SHALL be OpenTodo, Family, Read, Wall, then later apps, then by address. The app the person is in SHALL NOT be in the row. With no other app there SHALL be no row, no gap and no hint. On the icon rail the icons SHALL stack above the avatar; below 768 px the row SHALL be in the drawer's footer. The row SHALL be drawn from local data and stay in place offline. A link SHALL send no referrer.

#### Scenario: One click on a computer
- **WHEN** a person with Family and Read opens OpenTodo at 1280 px
- **THEN** the marks of Family and Read are above their name at the foot of the sidebar, without words, and activating Read's opens Read in the same tab

#### Scenario: Two taps on a phone
- **WHEN** the same person opens the drawer on a 390 px wide phone and taps Family's mark
- **THEN** Family opens

#### Scenario: OpenTodo alone
- **WHEN** a person with no other app opens OpenTodo
- **THEN** the footer is as it was before this change

#### Scenario: Screen reader
- **WHEN** a screen reader user reaches the row
- **THEN** they hear the landmark "Your apps" and the links "OpenTodo Family" and "OpenTodo Read"

#### Scenario: Two homes
- **WHEN** the list holds two Family addresses
- **THEN** two icons show, named "OpenTodo Family, home.example.com" and "OpenTodo Family, lake.example.com"

#### Scenario: Wall
- **WHEN** a person connects OpenTodo Wall to their OpenTodo
- **THEN** its mark comes after those of Family and Read, and its link is named "OpenTodo Wall"

### Requirement: Your apps in Settings
Settings → Integrations → Your apps SHALL list the person's apps, each with its mark, name and whole address, and a Remove action with Undo. Add an app SHALL ask for the app, among those this version knows, and its address, and SHALL say beside the field what is wrong with an address that breaks the rules. An app that the person removed SHALL leave the list and the row, and SHALL stay out when it puts the same address again; adding that address by hand SHALL bring it back. The page SHALL work offline like other preferences.

#### Scenario: Read without a link
- **WHEN** a person whose Read is not connected to OpenTodo adds Read with its address
- **THEN** Read is in the list and its icon in the sidebar

#### Scenario: Removed stays removed
- **WHEN** a person removes Family and Family puts its address again with a new token
- **THEN** Family is neither in the list nor in the row

#### Scenario: Nothing yet
- **WHEN** a person with no other app opens the page
- **THEN** the page shows only the Add an app action

### Requirement: The same row in every app of the family
An app of the family that is connected to a person's OpenTodo SHALL put its own address when it is connected, when that address changes and once a day, and SHALL remove its entry when it is disconnected. It SHALL show the person's other apps, OpenTodo first, as icons at the foot of its sidebar or rail with the names as in OpenTodo; where it has no sidebar on a phone it SHALL show them as rows with icon and name at the top of its settings. It SHALL keep the last list it received and show it when OpenTodo does not answer. An app that is not connected SHALL show no row. A screen that is not one person's own, such as a home's shared tablet or a helper's link, SHALL NOT show the row. An OpenTodo too old to have the list SHALL be shown alone.

#### Scenario: Family on a phone
- **WHEN** a person with Read opens Family's settings on a phone
- **THEN** OpenTodo and OpenTodo Read are the first rows, each with its icon and name

#### Scenario: The kitchen tablet
- **WHEN** Family runs as the home's shared tablet
- **THEN** no other app is shown

#### Scenario: OpenTodo does not answer
- **WHEN** a person opens Read while OpenTodo is down
- **THEN** Read shows the icons of the last list it received

#### Scenario: Read on its own
- **WHEN** Read is not connected to OpenTodo
- **THEN** Read shows no row
