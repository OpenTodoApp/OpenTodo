# Design: import your own comments

## Context

`internal/importer` writes an own export through `sync.Apply` as the importing account (device `import`, with `WithoutCommentLimit`). `internal/sync/comments.go` accepts a new comment only when the batch names its task and an `author_id` equal to the submitting account, and a `reactions.<account>` key only for that account. Design D3 of `import-completeness` therefore skipped every comment. This change narrows D3 for the comments the importing account wrote, without touching the sync rules.

## Decisions

### D1. Whose comments

A comment row is imported when its `author_id` is the importing account, which is exactly what the server accepts. Every other comment is skipped with the reason "comment of another person" and counted. The exporting account is not treated as the importer (unlike time entries, `time-tracking` D11): a time entry is the account's own measurement, while a comment is words shown under a name to other members, so rewriting its author would put one account's words under another. The file-level note gives both counts once, whenever either is not zero: "12 comments imported, 3 by other people not imported" (live comments; tombstones are imported or skipped quietly).

### D2. What is kept

Ids, `task_id`, `body`, `mentions`, `parent_id`, `created_at`, `edited_at`, `deleted_at` are carried as exported. `mentions` is filtered by the server at receipt to current members of the task's shared project, as for any comment (empty on a personal task). The export folds reactions into `reactions` (name → accounts) and `my_reactions`; the import writes `reactions.<importing account>` from the names that list the importing account and drops every other account's (the server refuses them anyway). A comment whose task is neither in the file nor in the account is a row error, as for reminders.

### D3. Replies whose parent is not imported become top-level

A reply whose `parent_id` names a comment that is neither imported by this plan nor in the account is imported with `parent_id` null. Alternative: drop it. Rejected: it is the account's own words, and dropping it loses them because someone else started the thread. Readers already show a reply with a missing parent as its own thread (`ThreadOrder`), so writing null states what devices show and keeps the stored thread honest. A parent skipped past the cap (D4) is the exception: the reply keeps its `parent_id`, since importing the file again brings the parent and the thread is whole.

### D4. Re-import and the cap

A comment whose id the account already has is skipped like any own-export entity (`already exists`, a tombstone is never resurrected, `overwrite` updates the fields that differ, which only the author may). Importing the same file twice creates no duplicate. Import comments do not count against the per-account comment limit; `MaxComments` (5,000 per import, `todoist-notes-comments` D3) bounds them, and the rest are skipped with a note. Importing the file again brings the rest, since the first ones exist by then. Reactions are compared as sets, so an `overwrite` import reports no update for the same reactions stored in another order.

### D5. Guest replies through a task page

A guest's reply (`guest_name`, `page_id`, `task-pages` D4) is authored by the page's publisher. The server accepts `page_id` from the importer only when it names a task page of that task the account published. If that page is not there, the server would refuse `page_id` and `guest_name` but keep the body, and the guest's words would read as the importer's own. So a guest reply is imported only when its page is one of the account's pages for the same task (read from `task_pages` while planning); otherwise it is skipped and counted with the other people's comments. A guest reply the account already has is reported as existing, even when its page was unpublished since.

### D6. Attachments on comments

An attachment keeps its `comment_id` when that comment is imported by this plan or is already in the account, on the attachment's task and by the importing account (the attachment rule of `attachments` D1); otherwise it is cleared, as before. Comment rows come before attachment rows, so the comment is created in the same or an earlier batch.

## Data model impact

None: comments use the existing `comment` schema; `Totals.comments` is an additive preview field counting the live comments an import creates (a Todoist import's too). Offline devices receive the comments as ordinary ops and converge by last-writer-wins. Undo of the job removes them (comments were already in the undo order).

## Risks

- A new comment that mentions a current member of a shared project notifies them, as any new comment does. Only comments the account does not already have are created, so a restore over the same data notifies nobody.
