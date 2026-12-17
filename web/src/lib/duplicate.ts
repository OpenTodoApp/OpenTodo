// Duplicate a task, loading the template code (lib/templates) on first use: a menu
// item and a shortcut call it, but nothing on the first screen needs that code.
export const duplicateTask = (id: string): Promise<string> => import('./templates').then((m) => m.duplicateTask(id))
