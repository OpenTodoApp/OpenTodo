# Design

## D1. The password

An app password is for contacts or for calendars, chosen when it is made and fixed: a phone that shows people reads no tasks, and the calendar passwords already given out do not begin to show people. The kind is a row in a side table, as for events (`caldav-events`). A binary from before this change does not know the table, so such a password also has a scope that covers no list. It is typed on a phone, so it is four groups of five letters and digits that are not taken for one another: 100 random bits.

## D2. The address

`/dav/` is the address for both, behind the owner's one switch, the same limits on failed sign-ins and the same refusal of encrypted accounts. Under a contacts password only the root, the principal, `/dav/addressbooks/<user>/` and the one book `people` in it exist; everything else is 404. `/.well-known/carddav` leads there. The book answers PROPFIND, `addressbook-query`, `addressbook-multiget` and `sync-collection`, GET, PUT and DELETE; its token is the op log's cursor, as for calendars.

## D3. The card

A card is served from the person: name, nickname, ways to reach them and the birthday of somebody who lives. What an app wrote is kept in the person's field `card`, with the file name and UID it chose: a line of it is served as it came while it still says what OpenTodo holds (a phone number with its types, an address in its parts, a name in its parts), left out once it does not, and always served when OpenTodo has no place for it (a social profile, a company). Pictures are not kept. What the user keeps to themselves is not in a card, as in an export. Because what is served is not byte for byte what was sent, a PUT returns no ETag and the app reads the card again.

A PUT writes only the fields that say something else. The company of a card becomes About when that is empty, and a note is added to To remember: neither ever replaces what is there.

## D4. Deleting

Deleting somebody in a contacts app archives them. An address book is emptied with one tap, and what the user noted about somebody is not in it to be missed. Writing the card again brings them back. An archived person is not in the book; one who has died is, without a birthday, until archived.

## D5. The dialog

Three buttons, one tap: the password is made and named after the choice, so there is nothing to fill in. For the owner it also turns the server's switch on, and says so before. A phone that never signed in is "Not connected yet".
