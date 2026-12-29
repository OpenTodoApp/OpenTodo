# Export people as contacts

## Why

People come in from a vCard file or an address book, and only leave in OpenTodo's own export, which no phone opens. The maintainer chose this on 2026-12-28 as one of six things worth taking from Monica.

## What Changes

- **Export contact** in a person's menu, and **Export contacts** in the menu of People, save a vCard file made on the device.
- `ot people export` does the same in the terminal.

## Impact

- Spec: `people`. No new data, no new route.
