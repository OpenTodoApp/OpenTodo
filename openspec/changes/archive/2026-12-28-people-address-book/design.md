# Design

## Context

- `internal/calsync` is a WebDAV client with the outbound rules: private networks refused unless the owner allows them, credentials only to the typed host's site, redirects followed by hand, 4 MB an answer.
- `web/src/lib/vcard.ts` reads vCards on the device; the import dialog shows the choice.
- A browser cannot call a CardDAV server itself: none of them allows other origins.

## Decisions

### D1. Read once, keep nothing

`POST /api/v1/people/contacts` takes `{connection_id}` or `{server_url, username, password}` and answers `{contacts: [{name, nickname, about, remember, ways}]}`. The server reads the address book, answers and forgets: no row, no secret, no log of names. Only chosen people are saved, by ops from the device, so an encrypted account stores them encrypted.

Rejected: a kept connection that syncs, which stores everybody's details on the server to serve a choice made once, and needs an answer to who wins when both sides change. Answering with raw vCards, which makes every client parse them.

### D2. Who may ask

The server's calendar sync switch must be on: it is the owner's consent to requests to accounts its users name. A session confirmed in the last minutes, as for connecting a calendar; a full-access token not limited to workspaces with typed credentials. **A stored connection is read from a session only**: its password was given for calendars, and a leaked token must not turn it into the address book. The demo refuses the route. The limit of calendar checks per hour counts these too. An audit event records the read with the number of contacts, never a name.

### D3. Finding the address book

RFC 6764 and 6352: `/.well-known/carddav`, then the typed address, `current-user-principal`, `addressbook-home-set`, then each collection of type `addressbook`. Known hosts are mapped before the credentials are bound to a site: iCloud's addresses and mail domains to `contacts.icloud.com`, Fastmail's to `carddav.fastmail.com`; `caldav.` becomes `carddav.` for a connection elsewhere when the first address has no address book.

Members are listed by ETag, then fetched by `addressbook-multiget`, 100 at a time, whole, as every client asks for them. Photos can pass the 4 MB limit of an answer: the batch is halved and stays small; a single card that is too large is left out. At most 5,000 contacts, 16 MB of their text and 50 seconds, under the 60 of a response.

### D4. One reading of a vCard

`internal/persons` gets the twin of `vcard.ts`; both read `vcard.vectors.json`. A group is not a person.

### D5. In the dialog

The first step is a list of sources: when calendar sync is on, each connected CalDAV account and **Other address book…**, whose three fields are those of connecting a calendar; then the vCard file. The second step is the same choice for all, with its actions pinned under a long list and **Back** to the sources.

`ot people contacts --address --user` asks for the password without echo, lists who is found with who is already saved, and with `--add` saves those that match the given text, or `--all`.

## Security

- Request forgery: only through `calsync`'s client (D2, private targets refused before and at dialling).
- Answers from strangers' servers: size, count and time bound, XML depth bound, fields cut to what a person may hold, control characters removed, drawn as text.
- The password is in the request body, over the user's own connection, and in no log, error or audit event.
