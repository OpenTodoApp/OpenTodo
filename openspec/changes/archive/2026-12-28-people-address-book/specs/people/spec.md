## ADDED Requirements

### Requirement: Import from an address book
While calendar sync is enabled on the server, the People space SHALL import from a CardDAV address book: one of an account the user connected in calendar sync, or one given by address, username and app password. It SHALL show the people found and save only those the user chose, with the choice, marking and undo of a file import. The server SHALL keep neither the contacts nor a password given for it, and SHALL never write to an address book. At most 5,000 contacts are read; a larger address book is refused.

#### Scenario: From iCloud
- **WHEN** a user with a connected iCloud calendar chooses that account in the import
- **THEN** their iCloud contacts are listed, nobody is chosen, and after choosing two only those two are saved

#### Scenario: Wrong app password
- **WHEN** the address book's server refuses the username or password
- **THEN** the import says so, and nothing is saved

#### Scenario: Calendar sync off
- **WHEN** the owner has not enabled calendar sync
- **THEN** the import offers the file only, and the route answers 404

### Requirement: Address book API
`POST /api/v1/people/contacts` SHALL answer the contacts of an address book. It SHALL need a recently confirmed session or a full-access token without a workspace limit, SHALL read a stored calendar account only for a session, and SHALL refuse private network addresses unless the owner allows them.

#### Scenario: Not signed in
- **WHEN** the route is called without credentials
- **THEN** it answers 401

#### Scenario: A token and a stored account
- **WHEN** a full-access token asks for the contacts of a connected calendar account
- **THEN** it answers 403 `session_required` and calls no server

#### Scenario: Someone else's account
- **WHEN** a user names another user's calendar account
- **THEN** it answers 404
