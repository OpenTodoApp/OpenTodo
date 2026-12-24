# Design: caldav-priority-bands

## D1. The RFC's bands instead of thirds

The table was chosen for the values clients write for high, medium and low (1, 5 and 9), which both tables read alike. They differ at 4 and 6 only, and there the RFC is explicit: 1 to 4 is high and 6 to 9 is low ([RFC 5545, 3.8.1.9](https://www.rfc-editor.org/rfc/rfc5545#section-3.8.1.9)). Clients with a scale of ten can write those values.

## D2. No migration

A stored task keeps the priority it was read with. OpenTodo serves only 1, 5, 9 or none, which read the same as before, so a client that sends back what it was served changes nothing.

Data model: none. Image size and memory: none.
