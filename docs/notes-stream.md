---
title: Write in the Stream
summary: Jot a note in a second from the Stream, read your notes by the day you wrote them, and turn a thought into a task without losing it.
audience: user
section: Guides
specs: [notes-page, standalone-notes, rich-text-editing, voice-notes]
screens: []
order: 15
---
# Write in the Stream

<picture><source srcset="images/notes-stream-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/notes-stream-light.webp" alt="The Notes page in Stream mode: a New note field at the top, then today's notes under Today, each with its text and the time it was written."></picture>

The **Stream** shows your [notes](notes.md) as a journal: a field at the top for a quick note, and your notes below it, grouped by the day you wrote them. Choose **Stream** in the List | Stream | Graph switch at the top of the Notes page, or press `v` until it shows. A phone opens the Stream first; each device remembers the mode you chose last.

## Write a note

Type in the **New note** field (press `q` to reach it) and press <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>⌘</kbd>+<kbd>Enter</kbd> on a Mac) or **Save**. The field empties and keeps the caret, ready for the next thought. As in [quick add](quick-add.md), `#name` puts the note in that project and `@name` gives it that label, when the project or label exists; they show as chips under the field, and dismissing a chip keeps the word as text. <kbd>Esc</kbd> leaves the field and keeps what you typed for next time. **Undo** takes a saved note back. Where quick add offers dictation, the microphone works here too.

A note written here has no title: the list, the sidebar and the palette call it by its first line.

From any other screen, **New note** in the command palette opens the same field on top ([Find, pin and start notes](notes-home.md#start-a-note-from-the-search-field)), and the share screen can save a page as a note ([Capture](capture.md)).

## Read by day

Notes are grouped under **Today**, **Yesterday** and then the date, newest first, each day with its count. Each note shows when it was written, its project, its labels and how many open tasks came from it. Open a note to edit it; `j` and `k` move between notes and `p` pins one. Words in the search field show the matches in order of relevance instead of by day, and the search chips narrow the Stream as they narrow the list.

## Voice notes

**New voice note** in the [command bar](search.md) records a note out loud, from any screen. The sheet shows the time and how loud you are; **Pause** stops for a moment, **Done** (<kbd>Enter</kbd>) saves, and **Discard** (<kbd>Esc</kbd>) drops it, asking first after ten seconds. A recording stops by itself at 60 minutes.

With [dictation](quick-add.md#voice) turned on for this browser, the words appear under the timer as you speak. They go into the note after the recording, a new paragraph wherever you paused and the first sentence becomes the title.

**Transcribe** on a recording writes it down later, through the server's [speech service](self-hosting/speech-to-text.md) or [your own OpenAI or Gemini key](assistant.md#use-your-own-provider-and-key). The sheet says where the audio goes before sending; **Add to note** puts the words below the recording.

The recording is kept in the note as a file, like any [attachment](attachments.md): it syncs, counts toward your space and is encrypted with an encrypted account. The note plays it in place: drag along the wave or use <kbd>←</kbd> and <kbd>→</kbd> to move by five seconds, and pick 1×, 1.5× or 2×, which the device remembers.

## From a note to a task

**Make task** in a note's menu, or <kbd>t</kbd> on the focused note, makes a task and keeps the note ([Notes and tasks](notes-to-tasks.md#making-a-task-from-a-note)). When a note has done its job, **Shelve** (<kbd>e</kbd>) takes it out of the Stream without deleting it ([Shelve notes](notes-bulk.md#the-shelf)), and [Resurface](notes-resurface.md) brings older notes back for a second look.

The Stream reads the notes on your device, so it works offline and with [end-to-end encryption](e2ee.md).
