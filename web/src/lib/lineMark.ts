// Writing a line's mark into its note (OpenSpec change note-block-refs, design D2):
// an edit of the note's Markdown, folded into its document as a restore is, so a
// concurrent edit elsewhere in the note merges. A line that has a mark keeps it.
import { markLine, type NoteLine } from './blockRef'
import { db } from './db'
import { mutate } from './ops'

/** The line's mark, written into the note first when it has none; null when the line or the note is gone. */
export async function markNoteLine(id: string, line: Pick<NoteLine, 'at' | 'source'>): Promise<string | null> {
  const row = await db.notes.get(id)
  if (!row || row.deleted_at) return null
  const text = row.description ?? ''
  const marked = markLine(text, line)
  if (!marked) return null
  if (marked.markdown !== text) await mutate('note', id, { description: marked.markdown })
  return marked.mark
}
