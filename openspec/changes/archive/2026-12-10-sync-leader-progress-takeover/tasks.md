## 1. Build

- [x] 1.1 Expose active exchange progress to the leader ping handler; keep idle and progressing leaders responsive.
- [x] 1.2 Add a multi-tab regression in `web/src/lib/syncLeader.test.ts` that stalls the first tab's exchange, then proves a follower takes the lock and sends the queued op.
- [x] 1.3 Update `docs/sync.md` and add a `changelog.d/Fixed/` fragment.

## 2. Checks

- [x] 2.1 Run the focused sync leader and sync tests, web typecheck, and targeted ESLint.
- [x] 2.2 Verify Linux PR CI: repository/OpenSpec checks, all web shards, docs, scale, server, Docker and security jobs pass.
