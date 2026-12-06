## 1. Specs

- [x] 1.1 Delta for `offline-first-sync` "Local store is the source of truth": the start on an unanswered status read. Verified by `make openspec-validate`.

## 2. Start-up

- [x] 2.1 `App.refresh`: the start fallback after two seconds as an unconfirmed ready phase, only for the latest read, the timer cleared on answer and unmount; sync and the relay wait for the confirmed phase. Verified by `web/src/app/startOnWeakNetwork.test.tsx` (hang, same account, other account, signed out, revoked, failure after opening, answer in time).
- [x] 2.2 `scripts/e2e-offline.mjs`: with `/api/**` held, a reload opens the local copy within ten seconds. Verified by running it against the built server.

## 3. Check

- [x] 3.1 `npm run lint`, `npm run typecheck`, the App start-up vitest files, `npm run build`, `make bundle-budget`, `make openspec-validate`, `make docs-check`; changelog fragment `changelog.d/Fixed/weak-connection-start.md`.
