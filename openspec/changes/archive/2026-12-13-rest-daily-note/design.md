## Decisions

- **D1 Path.** `PUT /api/v1/daily-notes/{day}`, not `/api/v1/notes/day/{day}`: the latter cannot be routed beside `/api/v1/notes/{id}/presence` and `/api/v1/notes/{id}/page` (a note id `day` would match both). `PUT` because the call is idempotent and names its resource.
- **D2 One draft.** The route fills the note exactly as the routine step "Get the daily note" does, through one function (`rules.DailyDraft`): the day's title in the user's date order, the template of the Daily notes settings (built-in Daily, a template note, or none) filled for the day at the user's local time, its labels, and the settings' project when it is live. Two writers that create the same day concurrently write the same id; their fields converge by last-writer-wins like any other create, and the document is built once by the fold-back (daily-notes, "One note per day").
- **D3 The setting.** The route works whether or not Daily notes is turned on: the setting only shows the entries in the apps, and a client calling the route asked for the note.
- **D4 Tokens.** Full tokens and sessions; `read` and `agent` tokens are refused on the write like every other note write. Workspace-limited tokens are not offered the route: a daily note is personal.
- **D5 Encrypted accounts.** The server holds no key, so it cannot write the title or text: a day without a note answers 409 `encryption_enabled`; an existing note is still answered.

## Data model

None: `day` and the name-based id already exist (daily-notes D1).

## Size

No dependency; no effect on image size or memory.
