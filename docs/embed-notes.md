---
title: Show a note inside another
summary: Show another note, or one of its sections, in place inside a note, always up to date.
audience: user
section: Guides
specs: [note-links]
screens: []
order: 20
---
# Show a note inside another

<picture><source srcset="images/note-embeds-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/note-embeds-light.webp" alt="A weekly review note showing the Budget section of the note Kitchen plan in place."></picture>

A note can show another note in place: the kitchen budget inside this week's review, a checklist kept in one note inside every meeting note. The text is not copied: the embed shows the other note as it is now, so a change there shows here too.

- Type `![[` and the name of a note, then pick it. You can also type `/` and choose **Embed note…**.
- The note appears on a line of its own. Its title at the top opens it.
- To show one section instead of the whole note, open the menu at the embed's corner and pick a heading. The section runs from that heading to the next heading of the same level.

An embed is read-only: to change the text, open the note it comes from. A note in the Trash, or one you cannot open, shows only its name, in grey. A note never shows itself inside itself, and embeds inside an embed stop after two levels.

The note stores the embed as `![Kitchen plan#Budget](?note=…)`, a link to the note, so exports, the API and the [Markdown vault](vault.md) keep it as a link, and it counts in **Linked references** ([Link notes, tasks and projects](note-links.md)).
