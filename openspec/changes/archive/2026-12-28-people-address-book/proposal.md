# Proposal

## Why

Contacts come into People from a vCard file, which means exporting it from iCloud or Nextcloud each time. A user asked to bring in their iCloud contacts with a choice of who comes across. This is the second half of the step announced as `people-calendar` in the `people` change; the first was `people-in-meetings`.

## What Changes

- **Import contacts** reads an address book too: iCloud, Fastmail, Nextcloud and any other CardDAV server, from an account already connected in Calendar sync, or with an address, a username and an app password.
- The found people go through the same choice as a file's: nobody is chosen at the start, someone already in People is marked, one Undo takes it back.
- **Nothing is kept**: the server hands the contacts to the device that asked, and keeps neither them nor a password typed for it. It never writes to an address book.
- **API and terminal**: `POST /api/v1/people/contacts` and `ot people contacts`.

It needs the server's **Calendar sync** switch, which already lets the server call a user's own accounts. No environment variable, no dependency. Not **BREAKING**.

## Out of scope

- Keeping an address book in step, and writing to one: a person saved here is the user's own from then on.
- Google and Outlook contacts, which need an OAuth permission of their own; their files import as today.
- An MCP tool: an AI app has no business in the whole address book.

ROADMAP: a `people-address-book` row under Shipped.

## Capabilities

### Modified Capabilities

- `people`: import from an address book.
