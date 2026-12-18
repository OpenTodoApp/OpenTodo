# Design

## D1. The mark is text at the end of the line

A line is found by a mark at its end: a space, `^` and six lower-case letters or digits (` ^k3f9a2`), the form other Markdown apps already read. It lives in the note's text, so it syncs, merges and survives edits around it like any word, and needs no new field. Only paragraphs and list items carry one; headings have sections (note-embeds D2). In a paragraph of several lines the mark goes at the end of its last line.

## D2. The mark is written when a line is first chosen

Choosing a line without a mark writes one into that note as an edit of its Markdown, folded into its document as a restore is (note-versions), so a concurrent edit elsewhere in the note merges. The id is random; one already in the note is never reused. A line that already has a mark keeps it. The note being edited is not offered: its own lines are a scroll away.

## D3. The reference keeps the link grammar

The reference is the link the notes already use, with the mark in its label: `[Title#^k3f9a2](?note=<id>)`, and `![Title#^k3f9a2](?note=<id>)` alone on a line for an embed. The address stays `?note=<id>` (note-links D1), so the Go scanner, the link index, Linked references and older clients see a link to the note, unchanged. When the editor writes the label back it keeps `#^id` after the current title, as embeds keep `#Heading`.

## D4. Reading and opening

A link to a line reads as the title, a chevron and the line's first words (at most 40 characters); when the mark is gone from the note it reads as a link to the note. Opening it opens the note, scrolls the line to the middle of the page and highlights it for two seconds. An embed of a line shows that line alone (a checklist item with its box, read-only) under the note's title; a missing mark shows the whole note, as a missing heading does.

## D5. Hidden, not removed

The editor draws the mark at size zero, and in the faint tone while the caret is on its line, so the writer sees it before typing after it. Rendered Markdown drops it from paragraphs and list items. Plain-text readers and the API see it as typed.
