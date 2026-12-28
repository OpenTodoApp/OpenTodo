# Proposal

## Why

The page of a person says what is open with them, but the moment it matters is the meeting with them. A user asked for exactly that: a person's open tasks beside a calendar event they are in. OpenTodo reads the user's calendars already, and knows only *whether* an event has guests, not who they are.

This is the first half of the step announced as `people-calendar` in the `people` change. Reading an address book (CardDAV) is the other half and a change of its own.

## What Changes

- **In an event's details**, the saved people who are in it, each with their open tasks. The name opens their page.
- **On a person's page**, the next meetings with them that this device knows, in Details.
- **Who is in an event**: the server keeps an event's guests (name and address) with its cached copy, only while the owner of the calendar has People on, and serves them to that person alone.
- **API, terminal and AI apps**: `guests` on the events route, the next meetings in `ot people show`, and `people` on `list_calendar_events` for an app the user lets see their people.

No invitation, no write to a calendar, no new outbound request, no environment variable, no dependency. Not **BREAKING**.

## Out of scope

- Adding a guest to an event, or making a person from one.
- Reading an address book over CardDAV.

ROADMAP: the `people` row under Shipped names it.

## Capabilities

### Modified Capabilities

- `people`: people in a calendar event, and their next meetings.
- `calendar-feeds`: the guests of a cached event.
