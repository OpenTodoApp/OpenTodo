# Working on OpenTodo

Self-hosted, local-first task manager: Go server + SQLite, React PWA embedded in the binary, field-level op-log sync. AGPL-3.0. Every rule in full and every package: `docs/contributing/packages.md`. The human guide: `CONTRIBUTING.md` and `docs/contributing/`.

The bar: simple purpose, architecture, design and implementation, as good as Linear's website or Apple Notes. Every change improves the user, developer and agent experience without breaking anything.

## Non-negotiables
1. **Specs before behavior.** A behavior change starts as an OpenSpec change and follows its lifecycle to archive (`docs/contributing/openspec.md`). It updates its docs in the same change.
2. **All data writes go through ops.** Server: `internal/sync`. Client: `web/src/lib/ops.ts` → `mutate()`. Membership is never an op.
3. **Op schema is additive.** Never rename or remove a field without a design doc. Regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`.
4. **Auth required by default.** Every route goes through `routes.handle(pattern, policy, handler)` in `internal/httpapi/policy.go`. `public("reason")` only when a spec says so.
5. **No telemetry, no third-party network calls except maps, no new mandatory env vars.** Outbound requests go through `internal/outbound`; maps only through `internal/maps`.
6. **Keep it small, use what helps.** A dependency is welcome when it makes the code simpler or smaller. It needs an AGPL-3.0-compatible licence and no network calls of its own. The pull request names it and its size impact.

## Delivery
- Push, open and update pull requests, and post to GitHub, without asking, once `make check` (or the checks for the touched area) passes.
- Never commit secrets or `.env` files.
- Report what was verified: the commands and their results, and which checks were skipped and why.

## Every change
- `make check` is what CI runs. Build the web app (`make web`) before `go build` or tests that import `internal/web`.
- Run the checks for what changed. The per-area list is in `docs/contributing/tests-and-checks.md`. `make ios` and `make android` run only when their folder changed.
- Changelog: one fragment in `changelog.d/<Section>/<name>.md`, never `CHANGELOG.md`.
- After editing docs, run `make docs` and `make docs-check`. `web/src/generated/help.json` is never committed.
- Request logic uses `s.now()` or `s.clock()`, never `time.Now()`.
- Visible changes follow `docs/interface-guide.md`. Reuse an existing component or story before adding one; a new reusable component gets a Storybook story (`make storybook`).
- Before working in `mobile/`, read `mobile/README.md`. No task semantics in Swift or Kotlin.
