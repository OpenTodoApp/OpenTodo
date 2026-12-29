# people Specification (delta)

## ADDED Requirements

### Requirement: People as an address book
While the owner allows calendar and contacts apps, the server SHALL serve a user's people who are not archived as one CardDAV address book to an app password made for contacts, and SHALL take changes from it as ops. A card SHALL hold the name, the nickname, the ways to reach them and the birthday of somebody who has not died, and SHALL hold nothing the user keeps about them otherwise. What an app wrote that OpenTodo has no place for SHALL be served back unchanged, except pictures. A stale write SHALL be refused with 412. The address book SHALL be refused to accounts with end-to-end encryption.

#### Scenario: A number changed on the phone
- **WHEN** the user changes Marta's number in the phone's contacts
- **THEN** her page in OpenTodo shows the new number, and her gift ideas and notes are as before

#### Scenario: A name changed here
- **WHEN** the user renames Marta in OpenTodo and the phone syncs
- **THEN** the phone shows the new name, and the social profile added on the phone is still there

#### Scenario: Deleted on the phone
- **WHEN** the user deletes Marta in the phone's contacts
- **THEN** she is archived in OpenTodo with everything kept, and unarchiving her brings her back to the phone

#### Scenario: Notes stay here
- **WHEN** the phone reads Marta, about whom the user noted a gift idea
- **THEN** the card does not have it

#### Scenario: Without a password
- **WHEN** the address book is requested without credentials or with an API token
- **THEN** the response is 401

#### Scenario: A group
- **WHEN** an app writes a group, or anything but one contact with a name
- **THEN** the response is 403 and nothing is written

### Requirement: Sync with phone
**Sync with phone** in the menu of People SHALL make an app password for contacts with one choice (iPhone, Android, another app), show the server, the user name and the password once with where to enter them, and list the connected ones with a way to disconnect each. For the owner it SHALL turn on the server's switch for calendar and contacts apps, having said so; a member SHALL be told to ask the owner.

#### Scenario: One tap
- **WHEN** the owner chooses iPhone while the switch is off
- **THEN** the switch is on, and the dialog shows the server, the user name and the password

#### Scenario: Encrypted account
- **WHEN** a user with end-to-end encryption opens Sync with phone
- **THEN** it says that it is not available and makes no password
