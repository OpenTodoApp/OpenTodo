# Design

## Context and decisions
The shell and Android frame both use `offersQuickAdd` for the add action and its reserved space. Return false for Notes routes with a standalone-note id or a daily-note day. Keep the existing plus on the Notes home and the existing Back and automatic save behavior. This avoids a new Done control or editor callbacks.

On phones, request title focus once when New note creates a blank note, extending the existing one-time body-focus request. Preserve upstream title-editing fixes. Search-created notes and daily notes retain body focus; reopening does not request title focus.

## Risks and verification
Back must retain pending title, rich-text and Markdown-source edits offline. Verify one note remains, the plus and its reserved space disappear while open, and Back restores the plus. Check the native frame receives the same add visibility, read-only notes remain read-only, and task/desktop behavior stays intact.

No data-model, dependency, image-size or server-memory impact. Interface budget: remove one control without adding chrome, destinations, scroll regions or shortcuts. Deploy and roll back with the ordinary web/server build.
