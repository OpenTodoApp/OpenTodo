# Design

### D1. A task line is a shape, not a node

A line is a task line when its paragraph holds one link to a task and nothing else but spaces, the shape Make tasks and Make subtask already write. No new node or Markdown syntax: the editor marks such paragraphs with a node decoration (`task-line`) recomputed on each document change; rendered Markdown sets the same class on the `<p>`. Any other text in the paragraph makes it a sentence with a link again.

### D2. The circle lives in the link chip

`RefChip` renders a circle button before every task link, hidden by CSS unless the paragraph is a task line; the link's own icon hides there. One component serves the editor's node view and rendered Markdown, so both read the same live state (`watchLinks` in the editor, `useRefTarget` in Markdown). The circle calls `completeWithUndo`, the task row's path (feedback, sound, Undo). The node view stops the press so the caret does not move. A habit's link keeps its leaf and no circle.

The circle follows the row's 16 px ring in the task panel's subtask list, neutral rather than the priority colour: the link target carries no priority, and adding it would make every link re-render on priority edits.

### D3. Rights

Ticking writes the task, not the note: anyone who may complete the task may tick the line, in a note they can only read too. A viewer of the task's project gets the usual refusal message.
