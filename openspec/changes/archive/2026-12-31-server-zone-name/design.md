## Context

`tz_offset:<uid>` holds the last offset a device sent with `POST /api/v1/sync`. `reportedZone` turns it into a fixed zone for every server-side date: REST/CalDAV/assistant reminder firing times, occurrence routes, away periods, digests and push repeats. The rules engine reads the offset directly.

## Decisions

**D1. Keep the name beside the offset, not instead of it.** `tz_name:<uid>` sits next to `tz_offset:<uid>`. Older apps, the CLI and other clients send only `tzOffset`; nothing they rely on changes.

**D2. A name counts only when it agrees with its offset.** The server keeps the name only if Go knows the zone (bundled tzdata) and the zone's offset at the server's now equals the offset sent with it. A mistaken or spoofed name can never move dates away from what the device itself reports. An offset-only report keeps a stored name that still agrees and drops one that does not (a trip with an older app).

**D3. One lookup for everyone.** `reportedZone` returns the named zone when there is one, so every server path that already asks for the user's zone gets seasons right without change. The rules engine, which works in offsets, takes the named zone's offset at its own now.

## Risks

- Two devices in different zones still take turns, as with offsets today.
- A server whose clock is wrong refuses names whose offset disagrees, and falls back to the offset: no worse than before.
