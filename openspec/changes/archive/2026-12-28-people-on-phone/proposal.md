# People in the phone's contacts

## Why

People come in from an address book once and go out as a file, so a number changed on the phone never reaches OpenTodo and the other way round. The maintainer asked on 2026-12-28 for People to become better than Monica, address book sync included.

## What Changes

- The server serves a user's people as a CardDAV address book, both ways, to an app password made for contacts. That password reaches the people and nothing else.
- People, menu: **Sync with phone** makes such a password for an iPhone, an Android phone or another app, says where to type it, and lists and disconnects the connected ones.
- What a contacts app stores that OpenTodo has no place for comes back to it unchanged.

## Impact

- Specs: `people`, `caldav-sync`. A new content field `card` of a person; a side table for app passwords; `contacts` in the app password routes.
- Not for accounts with end-to-end encryption, like CalDAV. Not tried on a real iPhone or Android phone, only with vdirsyncer.
