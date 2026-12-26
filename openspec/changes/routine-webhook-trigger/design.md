# Design

## Decisions

**D1. A trigger kind, not an address on every routine.** `webhook` takes no member. Like `manual` it never fires on events or a schedule, takes no condition in the editor and is run by the engine's Run now path, so the routine gains no new run machinery. Its output is the day of the call (`date`), as a schedule without a condition, so a step that reads the trigger gets today and "Log a habit" needs nothing wired. A device that does not know the kind lists the routine as made with a newer version, as for every newer trigger.

**D2. The address is server state, never synced.** `routine_hooks` (one row per routine: `rule_id`, `user_id`, the SHA-256 of the secret, `created_at`, `last_used_at`) lives beside the routine email stop links: delivery, not the routine's definition, so it is neither an op nor in the export. The secret is `oth_` and 32 random characters, shown once in the answer that makes it; making a new one replaces the old one at once. Deleting the routine, changing its trigger to another kind or deleting the account makes the address answer 404; the row goes with the account (`ON DELETE CASCADE`) or on the next call that finds the routine gone or with another trigger. A deactivated account's addresses answer 404. The secret's prefix is redacted from request logs like every other secret in a path.

**D3. A call is a run now by the address's maker.** `POST /api/v1/hooks/{secret}` resolves the secret, checks that the routine is live, still has the `webhook` trigger and is on, and runs it with the source `webhook` as the person who made the address, within every limit a manual run has (60 runs a minute and the daily cap per person, the server's pause, the automations switch, a shared routine's member check, encrypted accounts waiting for a device). The body is never read. An `Idempotency-Key` header of at most 64 characters makes a retried call answer the first run; without it every call runs. The answer is `{run_id, outcome}`, nothing about the routine's data.

**D4. Guessing costs.** A wrong secret counts against the caller's address like a public link (10 misses a minute, then 429 for every call from it, right ones included). A right secret is limited to 60 calls an hour. The route is `public` with that reason and `DemoDenied`.

**D5. Managing it needs a recent sign-in.** `POST /api/v1/rules/{id}/hook` makes or replaces the address and `DELETE` removes it; both need a recent sign-in, as the task feed does, because an address outlives the session that made it. `GET` answers `{hook: {created_at, last_used_at} | null}`. Only someone who may run the routine manages its address; each change is in the audit log.

**D6. The editor.** "When an app calls its address" sits in the When list after "Only when I run it". Its details show, for a routine not yet saved, "Save the routine to get its address"; then **Create address**; then the address once, with the secret reveal the task feed uses, and afterwards when it was made and last called with **New address** and **Remove**, each confirmed inline (the editor has no dialogs). A run it started shows "Called from its address" in the history.

## Proposal

No new pattern or layout: the trigger joins the When list and its details panel; the address uses the task feed's secret reveal and its made/last-used line. No workbench proposal.

## Interface budget

Nothing is added above a list or to a task; one choice in an existing list and one details panel. No shortcut.

## Data model

No op field. One server table, `routine_hooks`, created by a migration. No dependency; no effect on the image size or memory.
