## ADDED Requirements

### Requirement: Outlook add-in download
Settings → Capture → Bookmarklet and extension SHALL offer **Outlook** with a download of a manifest made for this server's origin, served at `GET /outlook/manifest.xml` to a signed-in session only. The manifest SHALL name only this server's origin for its pages and icons, and its id SHALL be the same for every download from one origin. When the server's origin is not https, Settings SHALL say that Outlook needs https and offer no download. The route SHALL write nothing.

#### Scenario: Download
- **WHEN** a signed-in user on `https://todo.example.com` downloads the add-in twice
- **THEN** both files name `https://todo.example.com` for every page and icon and carry the same id

#### Scenario: Signed out
- **WHEN** `GET /outlook/manifest.xml` is requested without a session or token
- **THEN** the server answers 401 and no manifest

#### Scenario: Plain http
- **WHEN** the app is open at `http://192.168.1.10:8080`
- **THEN** Settings explains that Outlook needs https and offers no download, and `GET /outlook/manifest.xml` answers 409 `outlook_needs_https`

### Requirement: Outlook add-in
The add-in SHALL add **Add to OpenTodo** to a message being read. Choosing it SHALL open this server's capture screen in an Outlook window with the message's subject as the line, "From: " followed by the sender's name and address as the description, and the message's Outlook on the web link as the URL; the person saves or cancels there, and the window closes after either. The add-in SHALL NOT read attachments and SHALL send nothing to the server before the person saves. It MAY read the message's plain text, cut to 16 KB, and SHALL hand it to the capture window only through Outlook's dialog messaging and that window's session storage, never in an address; the capture screen SHALL then offer **Add the email text**, off until the person turns it on on that device, and SHALL put the text after the description only while it is on. Its pages SHALL be static, public, and allowed to be framed only by Outlook's origins; every other page keeps refusing frames.

#### Scenario: Save an email
- **WHEN** the user reads "Invoice 42" from "Anna Rossi <anna@example.com>" in Outlook and chooses Add to OpenTodo, then Save
- **THEN** a task "Invoice 42" exists with a description starting "From: Anna Rossi <anna@example.com>" and the origin `{kind: "email", provider: "outlook", url: <the message link>, title: "Invoice 42"}`, and the Outlook window is closed

#### Scenario: Add the email text
- **WHEN** the user ticks Add the email text on the capture screen of "Invoice 42" and saves
- **THEN** the description is "From: Anna Rossi <anna@example.com>", a blank line and the message's plain text; the next email captured on that device starts with the switch on

#### Scenario: Email text left out by default
- **WHEN** a device has never turned Add the email text on and the user saves
- **THEN** the description holds no part of the message's text, and no address the add-in opened carried it

#### Scenario: Not signed in in that window
- **WHEN** the Outlook window has no session on the server
- **THEN** the sign-in screen shows, and after signing in the capture screen shows the message, ready to save

#### Scenario: Cancel
- **WHEN** the user cancels in the capture screen
- **THEN** no task is created, nothing reached the server, and the window closes

#### Scenario: Framed by another site
- **WHEN** a page outside Outlook frames `/outlook/command.html` or `/share`
- **THEN** the browser refuses the frame

## MODIFIED Requirements

### Requirement: Capture screen
`/share` SHALL show a quick-add style title field prefilled with the shared title (or the URL's host), a description prefilled with the shared text followed by the URL, a project picker defaulting to the Inbox, and Save and Cancel actions; Enter saves, Escape cancels, focus starts in the title. Saving SHALL create the task in the local store as one operation set that syncs and converges like any quick-add task; nothing SHALL be saved without the user's confirmation. When the payload carries an `http` or `https` URL, the saved task SHALL also carry the origin `{kind: "url", url, title}` with the shared title (not the edited task title) as `title`; a URL of a recognised issue host SHALL be stored as `kind: "issue"` with its provider and id, and an Outlook on the web message link as `kind: "email"` with provider `outlook` and the message id, both derived on the device without any request. The URL SHALL still be written into the description, so the notes read as before.

#### Scenario: Save with selection
- **WHEN** the capture screen is opened with title `Interesting article`, text `the quoted paragraph` and url `https://example.org/post` and the user presses Enter
- **THEN** a task titled `Interesting article` exists in the Inbox with a description of the quoted paragraph followed by the URL, with origin `{kind: "url", url: "https://example.org/post", title: "Interesting article"}`, and the screen returns to the previous view or closes if it was opened as a popup

#### Scenario: Issue page shared from the extension
- **WHEN** the extension opens the capture screen for `https://github.com/o/r/issues/7` with the page title and the user saves
- **THEN** the task's origin is `{kind: "issue", provider: "github", id: "o/r#7", url: "https://github.com/o/r/issues/7", title: <page title>}`, its notes end with the URL, and no request was made to that host

#### Scenario: Outlook message link
- **WHEN** the capture screen is opened with title `Invoice 42` and url `https://outlook.office.com/mail/deeplink/read/AAMk123` and the user saves
- **THEN** the task's origin is `{kind: "email", provider: "outlook", id: "AAMk123", url: <that link>, title: "Invoice 42"}` and its chip reads "Outlook"

#### Scenario: Share without a URL
- **WHEN** an app shares only a text
- **THEN** the task is created with the text as description and no origin

#### Scenario: Shared offline
- **WHEN** the device has no network and the user saves a shared page
- **THEN** the task with its origin is in the local store at once and both upload as one batch when the network returns

#### Scenario: File into a project
- **WHEN** the user picks the project "Reading" before saving
- **THEN** the task is created in "Reading"

#### Scenario: Cancel
- **WHEN** the user presses Escape
- **THEN** no task is created and the screen closes or returns to the previous view
