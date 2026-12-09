## Why

Watch edits, task reopens, and habit check-ins use the phone WebView's session cookie to make native REST writes. The phone engine must apply them as local operations so ordinary task rules, offline sync, and encryption apply.

## What changes

- Pass pending watch writes to the authenticated phone engine through the existing origin-scoped shell bridge.
- Retain the WorkManager receipt and give the worker an explicit result after the local transaction commits.
- Remove debug snapshot seeding from shipped APKs and keep the existing lightweight AndroidX future adapter.

## Scope

Advances the `wear-companion` roadmap row. Transport, pairing, watch screens, and the server API are outside this change.
