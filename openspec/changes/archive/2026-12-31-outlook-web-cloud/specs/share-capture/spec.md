## MODIFIED Requirements

### Requirement: Mail message recognition
When the popup opens on an open message in Gmail (`mail.google.com`) or Outlook on the web (`outlook.office.com`, `outlook.office365.com`, `outlook.live.com`, `outlook.cloud.microsoft`), the line SHALL be the message's subject, the origin SHALL be the message's permalink (the tab's own address) as an `email` origin with `provider` `gmail` or `outlook`, the message or conversation id from the address as `id`, and the subject as `title`, and the description SHALL start with "From: " followed by the sender's name and address when the header could be read. The extension SHALL obtain the subject from the tab's title and, when the title carries no subject — a list title, or a message open in the new Outlook on the web whose tab keeps the list title — from the reading pane's subject element (`CONV_<id>_SUBJECT`, or `MSG_<id>_SUBJECT`), and the sender from the message header elements, all through one script run on the user's click under `activeTab`; it SHALL NOT read the message body, SHALL NOT run on any page without a click, and SHALL hold no permission for the mail hosts. A selection that is the subject itself SHALL NOT be repeated in the description. A list view, a draft or a page whose message cannot be recognised SHALL be captured like any other page. In the app, such an origin SHALL show as a chip reading "Gmail" or "Outlook" that opens the message in a new tab, and `origin: gmail` and `origin: outlook` SHALL list the tasks in a filter.

#### Scenario: Gmail message
- **WHEN** the user opens the popup on a Gmail conversation whose tab is titled "Boiler service quote - me@gmail.com - Gmail" from "Acme Heating <quotes@acme.example>"
- **THEN** the line reads "Boiler service quote", the description starts with "From: Acme Heating <quotes@acme.example>", and the saved task's origin is `{kind: "email", provider: "gmail", id: <conversation id>, url: <the tab's address>, title: "Boiler service quote"}`

#### Scenario: The new Outlook on the web
- **WHEN** the user chooses Add to OpenTodo on a message open at `https://outlook.cloud.microsoft/mail/inbox/id/AAQk…` whose tab is titled "Mail - Anne-Marie Dupont - Outlook" and whose reading pane shows the subject "Invoice 42" from "Billing Team <billing@supplier.example>"
- **THEN** the line reads "Invoice 42", the description starts with "From: Billing Team <billing@supplier.example>", and the saved task's origin is `{kind: "email", provider: "outlook", id: <the message id>, url: <the tab's address>, title: "Invoice 42"}`

#### Scenario: Subject selected to right-click
- **WHEN** the user selects the subject "Invoice 42" and chooses Add to OpenTodo on the open message
- **THEN** the line reads "Invoice 42" and the description is the From line only, without the subject repeated

#### Scenario: Outlook list view
- **WHEN** the user opens the popup on the Outlook inbox list with no message open
- **THEN** the popup is filled like any page: the tab's title and address, and no "From:" line

#### Scenario: Header not readable
- **WHEN** the message header cannot be read (the page changed its structure)
- **THEN** the line is still the subject from the tab's title, the origin is still the permalink, and the description has no "From:" line

#### Scenario: Chip in the app
- **WHEN** a task saved from Gmail is shown in a list and in the panel
- **THEN** the chip reads "Gmail" with the subject as its tooltip and opens the message in a new tab

### Requirement: Clip to note from the extension
The browser extension SHALL offer "Clip to note in OpenTodo" in the context menu of pages and selections. It SHALL open the capture screen with the page's title, URL and selection and `kind=note`, also after the first-run options page. On an open message in Gmail or Outlook on the web it SHALL be filled as "Mail message recognition": the message's subject as the title and "From: " followed by the sender leading the text.

#### Scenario: Clip a selection
- **WHEN** the user selects a paragraph and chooses Clip to note in OpenTodo
- **THEN** the capture screen opens on Note with the paragraph as a quote and a link to the page

#### Scenario: Clip from a message
- **WHEN** the user selects a paragraph in a message open in Gmail or Outlook on the web and chooses Clip to note in OpenTodo
- **THEN** the capture screen opens on Note with the subject as its title, the paragraph as a quote with "From: " and the sender before it, and the message link as the source
