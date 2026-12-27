## Why

Boards are used for visual work: a renovation, repairs, a garden. People attach photos to those tasks, but a card shows only text, so each task has to be opened to see which picture is which (GitHub issue #3459). Trello and Vikunja show an attached image as the card's cover. This completes boards and attachments, which exist already, rather than adding a feature.

## What Changes

- A project board offers "Show covers on cards" in its page menu, next to "Show notes on cards": a personal choice per project, off by default, synced like the notes preview.
- When it is on, a card whose task has an image attachment shows that image as a cover across the top of the card, above the title (variant A "Full cover", chosen by the maintainer).
- The cover is the task's first image attachment unless someone chose another. In the task's attachments, while the project's covers are on, each image offers "Use as cover"; the current cover offers "Stop using as cover", which leaves the task without one.
- The choice is a new additive task field `cover`: "" (the first image), an attachment id, or "none".
- Encrypted images are decrypted on the device, as images embedded in notes are. A cover whose bytes this device cannot show leaves the card as it is today.

This refines **Boards** in `ROADMAP.md`. Out of scope: covers on saved views shown as boards, covers in list rows, the timeline or the native screens, a cover from a link or a video, cropping or a height setting, and covers chosen by the assistant tools.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sections-and-boards`: an opt-in picture cover on board cards, and the choice of a task's cover.

## Impact

One additive boolean `card_covers` on project preferences and one additive string `cover` on tasks in the op schema. No route, dependency, setting or environment variable. The card component loads the cover code only when covers are on. Older clients ignore both fields.
