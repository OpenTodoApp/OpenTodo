# Design

## Context

A CalDAV PUT already writes one operation per mapped field whose value differs (`update` in `internal/httpapi/davroutes/write.go`), ignores DTSTAMP, LAST-MODIFIED and SEQUENCE, and serves an ETag hashed from the encoded VTODO. Two inputs escaped that comparison: alarms matched only by UID, and `ical_extra` compared byte for byte.

## Decisions

### D1. An unnamed alarm equal to a served reminder is that reminder

Before creating a reminder for an alarm whose UID matches none, `alarmWrites` looks for the oldest served reminder of the same kind with the same offset (an absolute one: the same instant within a minute, the tolerance a served trigger already has) that no alarm of the write matched or names by UID. The alarm then goes through the path of a matched alarm, so a date change still moves its firing time. An alarm with another trigger still replaces the reminder, as Thunderbird's dialog relies on.

### D2. Client data compares as a set

`caldav.SameExtra` splits both remainders into top-level properties and nested components, puts each component's content in the same canonical order, and compares the sorted lists. iCalendar gives property and component order no meaning. A property moved into or out of a component, a repeated line or any changed value is still a change. When they are the same no op is written and the stored text, with its order, stays.

## Data model

None: no new field, no change to the op schema.

## Convergence and offline

Unchanged: the writes that remain are the same field-level operations under last-writer-wins. Writing nothing for an unchanged task keeps devices, ETags and CTags still, which is what lets two calendar apps settle.

## Size

No dependency; no effect on image size or memory.
