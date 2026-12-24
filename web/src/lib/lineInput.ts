// A line added without quick add on screen (the Android notification's reply, a capture
// from Siri), read as quick add reads it: every attribute it names reaches the task.
import { db } from './db'
import { createLabel, LabelExistsError } from './labels'
import { findLabel, parse, toTaskInput, type QuickAddInput } from './nlp'
import { parseContext } from './noteTasks'

/**
 * The task a line describes; the line itself when the parse is off or leaves no title.
 * `at` is when it was said ("tomorrow" counts from there). Labels the account does not
 * have are created as quick add creates them, or left out with `newLabels: false`.
 */
export async function lineInput(line: string, { at = Date.now(), newLabels = true }: { at?: number; newLabels?: boolean } = {}): Promise<QuickAddInput> {
  const ctx = await parseContext(at)
  const read = ctx ? parse(line, { ...ctx, dismissed: [] }) : null
  if (!read || !read.title.trim()) return { title: line }
  const labels = (await db.labels.toArray()).filter((l) => !l.deleted_at).map((l) => ({ id: l.id, name: l.name }))
  const known = newLabels ? read : { ...read, labels: read.labels.filter((name) => findLabel(name, labels)) }
  return toTaskInput(known, { labels, createLabel: labelByName })
}

async function labelByName(name: string): Promise<string> {
  try {
    return await createLabel({ name })
  } catch (err) {
    if (err instanceof LabelExistsError) return err.existing.id
    throw err
  }
}
