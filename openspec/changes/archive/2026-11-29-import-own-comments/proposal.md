# Import your own comments from an own export

## Why

GitHub issue #2181: importing an OpenTodo export (JSON or ZIP) back into the same account drops every comment and shows "X comments are not imported". Design D3 of `import-completeness` kept all comments out because a comment keeps its author and the sync engine accepts a comment only when its `author_id` is the account writing it. That rule does not stop the comments the importing account wrote itself: the import applies its ops as that account, so they pass the existing authorship check unchanged. Restoring a backup into the same account is the common case, and today it loses the account's own discussion.

## What Changes

- An own export's comments whose `author_id` is the importing account are recreated with their original ids, body, mentions, times, thread and deletion state, through the op log, as that account.
- Comments of other accounts are still not imported. The preview counts both in one note: "12 comments imported, 3 by other people not imported".
- Edge cases: a reply whose parent is not imported becomes top-level; only the importing account's own reactions are kept; a comment the account already has (by id) is skipped, so a second import creates no duplicate; a guest's reply through a task page is kept only while that page is the account's; an attachment keeps its `comment_id` when that comment is imported or already the account's on the same task; an import creates at most 5,000 comments, like a Todoist import.
- The preview's totals gain `comments` (additive).

No sync or authorization rule changes, no new op field, no new route, no new environment variable.

## Out of scope

- Comments of other accounts, including the exporting account's comments when it is a different account (an export from another server): the server only accepts comments authored by the account that writes them, and writing them under the importer would misattribute their words (`import-completeness` D3 stands for them).
- Matching other people's comments to accounts on this server by name or email.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `data-import`: "Own export completeness" imports the importing account's own comments.
