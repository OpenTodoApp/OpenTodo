## Decisions

- **D1: `▪` and `▫` start an item wherever they stand.** TickTick writes them itself, one before each item. The typed forms `[x]` and `- [ ]` count only at the start of a line, since they can be part of a sentence.
- **D2: a line without a mark is description.** Before, it was an open item. A checklist whose content has no mark at all is therefore a task with a description.
- **D3: a closed task closes its items.** TickTick hides open items with their completed task; here they would show as open tasks.

Data model: none. Image size and memory: unchanged.
