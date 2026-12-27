---
title: Record voice notes
summary: Say a note out loud from anywhere, play it back in place, and have it written down by your browser, your own AI key or your server.
audience: user
section: Guides
specs: [voice-notes]
screens: []
order: 16
---
# Record voice notes

<picture><source srcset="images/voice-notes-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/voice-notes-light.webp" alt="A note named after its first sentence, with a recording player at the top (play button, waveform, time and speed) and the words below it in two paragraphs."></picture>

A voice note is a [note](notes.md) that keeps what you said: the recording, which plays in place, and the words.

## Start a recording

- **New voice note** in the [command bar](search.md), from any screen.
- **New voice note** beside **Save** in the [Stream](notes-stream.md), or <kbd>r</kbd> on the Notes page.
- **Recording** in the `/` menu of a note you are writing: the recording and its words go in where the caret is, instead of into a new note.
- On a phone, press and hold the app's icon and choose **Voice note** (**New voice note** for the installed web app), or ask Siri **"Record a voice note in OpenTodo"** on iPhone.

The sheet shows the time and how loud you are. **Pause** stops for a moment, **Done** (<kbd>Enter</kbd>) saves and **Discard** (<kbd>Esc</kbd>) drops it, asking first after ten seconds. A recording stops by itself at 60 minutes.

If the tab closes or the browser stops while you record, the next recording sheet offers what was recorded until then: **Save it** or **Discard it**. Until you choose, it stays on this device only.

## The words

With [dictation](quick-add.md#voice) turned on for this browser, the words appear under the timer as you speak. They go into the note after the recording, a new paragraph wherever you paused, and the first sentence becomes the title, so search and [Make task](notes-to-tasks.md#making-a-task-from-a-note) work on what you said.

**Transcribe** on a recording writes it down later, through the server's [speech service](self-hosting/speech-to-text.md) or [your own OpenAI or Gemini key](assistant.md#use-your-own-provider-and-key) when the owner allows it. The sheet says where the audio goes before anything is sent; **Add to note** puts the words below the recording, and a note still called "Voice note" takes its title from them. A long recording is sent in parts of under a minute, so it takes a while.

With the [assistant](assistant.md) on, **Tidy the words** on the recording asks it to fix punctuation, drop filler words and false starts, and break the text into paragraphs, keeping what you said. Its change is shown for you to [review](assistant.md#ask-and-review) before anything changes.

To get tasks out of what you said, open the note and choose **Turn this into tasks** in the [command palette](search.md#commands). The assistant proposes one task per thing to do, with a date only where you said one, and nothing is added before you apply it. The note stays as it is.

## Play it back

The recording is kept in the note as a file, like any [attachment](attachments.md): it syncs, counts toward your space and is encrypted with an encrypted account. Drag along the wave or use <kbd>←</kbd> and <kbd>→</kbd> to move by five seconds, and pick 1×, 1.5× or 2×, which the device remembers.
