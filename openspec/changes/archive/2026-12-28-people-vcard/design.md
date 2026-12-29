# Design

## D1. The card

Version 3.0, which Apple, Google and Outlook all read. `web/src/lib/vcardWrite.ts` and `internal/persons/vcard_write.go` write the same bytes over shared vectors: `FN`, `N` (the last word taken for the surname, which only sorts), `NICKNAME`, `TEL`, `EMAIL`, `URL`, `ADR`, `BDAY` and a `UID`. A label of one's own is written as Apple does (`item1.X-ABLabel`), and so is a birthday without a year (`X-APPLE-OMIT-YEAR`), as the reader already reads both. An address is one line in People, so it goes into the street.

## D2. What stays out

A contact is often passed on. About, To remember, gift ideas, details, circles, ties and rhythms are what the user keeps to themselves, so no card has them; the documentation says so. Somebody who has died has no birthday in it, or the phone would remind of it. The whole of People is in the account's export.

## D3. Where

Made on the device, so it works offline and with encryption; whoever this device cannot read is left out. The API already returns each person, and an AI app has no use for a file: neither changes.
