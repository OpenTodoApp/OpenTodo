## ADDED Requirements

### Requirement: Notice wakes are counted apart from reminders

The relay SHALL accept a third wake kind, `notice`, signed like the others, and push for it a fixed alert built from the kind alone (`title-loc-key` `PUSH_NOTICE_TITLE`, `loc-key` `PUSH_NOTICE_BODY`, `mutable-content`, category `opentodo.notice`, priority 10, expiring in an hour), carrying nothing a caller sent. It SHALL count notice wakes per device in counters of their own, at most 12 an hour and 60 a day, so that notices never use up a device's `due` wakes, and the address and instance limits apply to them as to the other kinds. A server SHALL treat a relay that refuses the kind as invalid as one that does not know it yet: it holds its notices for a while, without counting the refusal against the device or its reminders.

#### Scenario: Notices do not take a reminder's room
- **WHEN** a device has had 12 notice wakes in the last hour
- **THEN** a 13th is refused with 429, and a `due` wake for the same device is still sent

#### Scenario: An older relay
- **WHEN** a relay without the kind answers a notice wake 400 `invalid`
- **THEN** the server sends no notice wake to that device for six hours, and its due and refresh wakes go on
