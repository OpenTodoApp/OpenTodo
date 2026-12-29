---
title: Write notes together
summary: See who else has a shared note open and where they are writing, and comment on its passages.
audience: user
section: Guides
specs: [notes-presence, note-comments, standalone-notes]
screens: []
order: 17
---
# Write notes together

<picture><source srcset="images/write-together-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/write-together-light.webp" alt="The note Kitchen plan open, with Bob's picture in its top corner and his cursor, labelled Bob, at the end of the line about the counter top."></picture>

A [note](notes.md) in a shared project belongs to everyone in the project: editors can change it, viewers can read it. Two people can write in it at the same time, offline too, and both sets of changes are kept.

## See who is here

While someone else has the same note open, their picture shows in the note's top corner. Their cursor shows in the text as a thin line in their colour, with their first name above it, and moves as they write. When they close the note, or their device goes quiet for about 40 seconds, both go away. Your own other devices are not shown.

Your cursor shows to them the same way while you are writing. A note that is not in a shared project is never shared like this: nobody else can open it, and for an [encrypted account](e2ee.md) its words never leave your devices.

## Comment on a passage

Select some words and choose **Comment**: the button beside the selection, **Comment** in the toolbar's **More** menu on a phone, or <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>M</kbd> (<kbd>⌘</kbd>+<kbd>⌥</kbd>+<kbd>M</kbd> on a Mac). The words are marked in the text and the thread shows under the note, with the words it is about.

- Anyone who can see the note, viewers included, can **Reply** and **Resolve**. A resolved thread folds under **Resolved** and its words are no longer marked; **Reopen** brings it back.
- Click marked words to find their thread; click a thread's quote to select its words.
- The mark follows its words while the note changes. When the words are deleted, the thread stays with its quote.

Comments on a note don't notify anyone yet and stay out of the project's activity. An AI assistant you allow to make changes can read the threads, reply and resolve them, so you can comment "this is too formal" and have it rework the passage: see [Comment threads on notes](mcp.md#comment-threads-on-notes).

## For developers

Presence is kept in the server's memory only and reaches the others through the [live-update stream](sync.md#live-updates); see the presence routes in the [API](api.md). A comment on a passage fires the `comment.*` [webhook events](webhooks.md#payload-version-1), with the note in `data.note`.
