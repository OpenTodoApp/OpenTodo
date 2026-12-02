# Proposal

## Why

A project page can show its completed tasks; Today cannot, unless the account is in a method mode or has a Today limit, where "Show done today" sits in Today's menu (GitHub issue 2163). In Simple lists, the default, there is no way from Today to see what you finished today. The group already exists (Done today, `today-closed-list`); only the switch is out of reach.

## What Changes

- Today's **Display options** offer **Completed tasks** (Hide or Show), the row saved views already have. It is the Done today preference: Show ends Today with the folded Done today group, Hide removes it. Every mode gets it; the default stays as it is (shown in the method modes, hidden in Simple lists).
- **Reset** on Today also clears a stored Completed tasks choice, back to the mode's default.
- Today's menu no longer has "Show done today" / "Hide done today": one switch, in Display options. "Limit Today…" stays in the menu, and the Settings switch stays.
- Which tasks Done today lists is unchanged and now stated: every task completed during the logical today, whatever its date, a recurring task by its completed occurrence.

Out of scope: Upcoming and the Inbox (Upcoming looks ahead; the Inbox's finished tasks are in Completed), a per-device switch like a project's, interleaving completed rows with open ones, and changes to the phone's Today glance. Advances the ROADMAP's Today work (Today limit and Done today).

No new field, no op schema change, no new environment variable. Not **BREAKING**.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `builtin-view-options`: Today offers Completed tasks; it is the one option that adds rows (Done today); Reset clears it.
- `today-closed-list`: the Done today group is switched from Display options; Today's menu keeps only "Limit Today…".

## Impact

- `web/src/lib/listDisplay.ts` (Today's `showCompleted`, stored as `today_done`), `web/src/app/task-list/useListModel.ts`, `useListDisplay.tsx`, `ClosedListActions.tsx`, `ListMenu.tsx`.
- Catalogs: "Hide done today" removed from every language.
- Docs: `docs/arrange-built-in-views.md`, `docs/today-limit.md`.
- Baselines: `screens-built-in-view-display--today` (light and dark) gains the Completed tasks row.
- Phone: the panel is shared, so the phone's Display options get the row with no change under `web/src/phone`.
