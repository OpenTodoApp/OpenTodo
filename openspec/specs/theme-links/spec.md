# theme-links Specification

## Purpose
Lets a theme, or a light and dark pair, travel as a link or as pasted text and come into a user's app in one step. The theme is carried as data the user holds, so the app never fetches it, and the public theme library can offer Open and Copy for any instance.

## Requirements

### Requirement: Theme link format
A theme link SHALL be any `http` or `https` URL whose fragment carries a `t` parameter (`#t=<payload>`, with other `&`-separated parameters allowed and ignored). The payload SHALL be the link version `1`, a `.`, and the base64url text (without padding) of the raw DEFLATE compression of the UTF-8 JSON of an array of one or two theme documents. Two documents SHALL be one of kind `light` and one of kind `dark`. The payload SHALL be at most 64 KB and its decompressed JSON at most 40 KB, and each document SHALL be a valid theme document of at most 16 KB after migration, by the same rules as a theme file. A link that breaks any of these rules, or carries an unknown link version, SHALL be refused as a whole. Decoding SHALL happen on the device. The host and path of a theme link SHALL never be requested because of the link, and a `$schema` inside a document SHALL never be fetched. The format SHALL be documented, and the app and the published theme kit SHALL encode and decode one shared set of example links identically.

#### Scenario: A pair in one link
- **WHEN** a link's payload decodes to Harbour Light (kind `light`) and Harbour Dark (kind `dark`)
- **THEN** both themes are read from it and no request is made to the link's host

#### Scenario: Two dark themes
- **WHEN** a payload decodes to two documents of kind `dark`
- **THEN** the link is refused, saying a link holds one theme or one light and one dark theme

#### Scenario: A future version
- **WHEN** a payload starts with `2.`
- **THEN** the link is refused, saying it needs a newer version of OpenTodo, and nothing is written

#### Scenario: Shared examples
- **WHEN** a contributor changes the encoder so that the app's output for a shared example differs from the kit's
- **THEN** the shared link test fails naming the example

### Requirement: Opening a theme link on an instance
Visiting `/theme` on an instance with a theme link fragment SHALL open Settings › Appearance with the link's themes in the Add theme sheet, and SHALL remove the fragment from the address and from the history entry. A visitor who is signed out SHALL be asked to sign in first, and the themes SHALL open in the sheet after sign-in on the same device. The link SHALL be kept only on that device and for at most one hour, and never sent to the server. Once the app is loaded, opening a theme link SHALL work offline. A link that cannot be read SHALL open Settings › Appearance with a message saying why, writing nothing. `/theme` without a theme fragment SHALL open Settings › Appearance.

#### Scenario: One click from the library
- **WHEN** a signed-in user opens `https://todo.example.com/theme#t=1.…` from the library
- **THEN** Settings › Appearance shows the Add theme sheet with the link's theme, and the address bar reads `https://todo.example.com/settings/appearance/theme` with no fragment

#### Scenario: Signed out
- **WHEN** a signed-out visitor opens a theme link on their instance and signs in with a password and a second factor
- **THEN** after sign-in the Add theme sheet shows the link's themes

#### Scenario: Offline
- **WHEN** the installed app is offline and the user opens a theme link to their instance
- **THEN** the sheet shows the themes, and a theme added from it syncs when the device is back online

#### Scenario: Damaged link
- **WHEN** a link was cut short when copied
- **THEN** Appearance says the theme link is incomplete, and nothing is written

### Requirement: Paste theme
Your themes SHALL offer **Paste theme**, and pressing Cmd+V (Ctrl+V elsewhere) on the Appearance page while no text field has focus SHALL do the same with the pasted text. Paste theme SHALL accept a theme link from any host, a theme document as JSON (comments and trailing commas allowed, at most 64 KB) and a VS Code colour theme (at most 1 MB). A theme link or a theme document SHALL open the Add theme sheet. A VS Code colour theme SHALL open the existing import report. Anything else SHALL say that the clipboard holds no theme, writing nothing. Where the browser does not let the app read the clipboard, Paste theme SHALL open a field to paste into. The text SHALL be read on the device and never uploaded. The shortcut SHALL be registered in the shortcut registry without a conflict and apply only on the Appearance page.

#### Scenario: Paste a link
- **WHEN** a user copies a theme link from a chat message, opens Appearance and presses Cmd+V
- **THEN** the Add theme sheet shows the link's themes

#### Scenario: Paste a theme file's text
- **WHEN** a user pastes the text of a `.opentodo-theme.json` with comments into the paste field
- **THEN** the Add theme sheet shows that theme

#### Scenario: Paste in a text field
- **WHEN** the focus is in the accent field of Appearance and the user presses Cmd+V
- **THEN** the text is pasted into the field and no sheet opens

#### Scenario: Not a theme
- **WHEN** the clipboard holds a shopping list
- **THEN** Appearance says the clipboard holds no theme, and nothing is written

#### Scenario: On a phone app
- **WHEN** a user of the iOS app copies a theme link in the browser and taps Paste theme in the app
- **THEN** the Add theme sheet shows the link's themes

### Requirement: Add theme sheet
The Add theme sheet SHALL show each theme it holds with its name, author, kind, swatches and a "Low contrast · n" mark when it has contrast warnings, and SHALL offer **Add and use**, **Add**, **Edit first** and **Cancel**. **Add** SHALL save each theme as a custom theme of the user. **Add and use** SHALL also set each theme's side (its kind) to it. **Edit first** SHALL open the theme in the editor as an unsaved draft; for a pair it SHALL open the theme of the side the app is showing, and the other is not added. A theme whose document, apart from its id, name and `$schema`, equals one of the user's custom themes SHALL reuse that theme instead of adding a copy. A new theme SHALL get a new id, be renamed when its name is taken, and be stored without `$schema`, as an imported file is. When the themes to add would take the user past 20 custom themes, Add, Add and use and Edit first SHALL be unavailable with the existing message saying to delete one first. Adding SHALL write the same operations as saving a custom theme and choosing it in Settings: it works offline with effect at once, syncs later and converges as those do. After adding, a toast SHALL offer Undo, which removes the themes added and restores the sides it changed. Cancel and Escape SHALL close the sheet without writing.

#### Scenario: Add and use a pair
- **WHEN** a user in system mode chooses Add and use for Harbour Light and Harbour Dark
- **THEN** both are in Your themes, the light side is Harbour Light and the dark side Harbour Dark, and the user's other devices show the same after sync

#### Scenario: The same theme again
- **WHEN** a user opens the link of Harbour Dark, which they added last week, and chooses Add and use
- **THEN** no second Harbour Dark is created, and the dark side is set to the one they have

#### Scenario: At the limit
- **WHEN** a user with 19 custom themes opens a link holding a pair
- **THEN** Add, Add and use and Edit first are unavailable and the sheet says to delete a theme first

#### Scenario: Undo
- **WHEN** a user chooses Add and use for a dark theme and then Undo in the toast
- **THEN** the theme is removed and the dark side is what it was before

### Requirement: Browse themes link
Your themes SHALL offer **Browse themes**, a link that opens `https://open-todo.app/themes/` in a new tab or, in the iOS and Android apps, the system browser. Its fragment SHALL carry `from=` and the origin of the user's instance (its scheme, host and port) and nothing else. No path, user, account or version SHALL be in the link, and the link SHALL use the fragment and not the query, so the address never reaches the website's server logs or analytics. The link SHALL work without anything stored on the website. Offline, it SHALL behave like the app's other links to open-todo.app.

#### Scenario: From a self-hosted instance
- **WHEN** a user of `https://todo.example.com` chooses Browse themes
- **THEN** a new tab opens `https://open-todo.app/themes/#from=https%3A%2F%2Ftodo.example.com`

#### Scenario: Nothing else leaves
- **WHEN** the link is inspected
- **THEN** it holds no query string and no part of the instance address beyond its origin

### Requirement: Theme links are accessible and translated
The Add theme sheet, the paste field and the actions in Your themes SHALL be design-system primitives with stories in light and dark, operable by keyboard alone, with names announced to assistive technology, and available in the app's six languages. Theme names and authors SHALL be shown as written in the link.

#### Scenario: Keyboard only
- **WHEN** a keyboard user presses Cmd+V on Appearance with a link in the clipboard, tabs to Add and use and presses Enter
- **THEN** the themes are added and in use, and the toast with Undo is announced
