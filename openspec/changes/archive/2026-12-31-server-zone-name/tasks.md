## 1. Server

- [x] 1.1 Sync accepts `tz`; keep `tz_name:<uid>` when it agrees with `tzOffset`, drop it when an offset-only report disagrees
- [x] 1.2 `reportedZone` answers the named zone first; routines take its offset at their now
- [x] 1.3 Tests: kept, kept on an offset-only report, refused when wrong, dropped after a trip; routine offset by season

## 2. App

- [x] 2.1 The web app sends its IANA zone with every sync

## 3. Docs

- [x] 3.1 `docs/api.md`, `docs/sync.md`, `docs/build-a-client.md` and a changelog fragment
