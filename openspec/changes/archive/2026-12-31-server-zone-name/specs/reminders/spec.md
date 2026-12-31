## ADDED Requirements

### Requirement: The server works out dates in the person's named zone

A device SHALL send its named time zone (IANA, such as `Europe/Rome`) with its zone offset when it syncs. The server SHALL keep the name only when it knows the zone and the zone's offset at that moment equals the offset sent with it, and SHALL then work out the person's dates in that zone, each date with its own season's offset: firing times it computes for reminders, logical today, digests and routines. A sync that sends only an offset SHALL keep the stored name while its offset agrees and SHALL drop it otherwise; without a kept name the server SHALL use the last reported offset, as before (GitHub issue #3706).

#### Scenario: A summer date written in winter

- **GIVEN** the person's app synced in January from `Europe/Rome` with offset +60
- **WHEN** an assistant gives a task a due of 1 July at 09:00 with a reminder at due time
- **THEN** the server sets the reminder to 07:00 UTC, 09:00 Rome summer time

#### Scenario: A name that disagrees with its offset

- **WHEN** a sync sends `tz` `America/New_York` with offset +60
- **THEN** the server keeps no name and uses the offset +60

#### Scenario: An older app after a trip

- **GIVEN** the server keeps `Europe/Rome`
- **WHEN** a sync sends only offset −300
- **THEN** the server drops the name and uses −300
