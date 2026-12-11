// Every way a task opens (`openTaskPanel`, `openTaskPage`) calls `taskOpening()` first,
// so state meant for one open can expire on the next (OpenSpec change
// statistics-time-entries, design D4: the one-shot dialog of task-detail/taskDialogs.ts).
// A module of its own, so panel.ts and taskTrail.ts need not import the task panel.

/** Registered once by the modules that keep per-open state, at import: never reset. */
const hooks = new Set<() => void>()

/** Run `fn` at the start of every task open; returns the unregister. */
export function onTaskOpening(fn: () => void): () => void {
  hooks.add(fn)
  return () => { hooks.delete(fn) }
}

/** A task is about to open. */
export function taskOpening(): void {
  for (const fn of hooks) fn()
}
