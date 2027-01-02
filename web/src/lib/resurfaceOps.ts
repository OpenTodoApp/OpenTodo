// Resurface's decisions (OpenSpec change notes-resurface, D3): Keep, Make task,
// Shelve and Delete, each one batch with one Undo that also puts the note back in today's queue.
import { db } from './db'
import { logicalToday } from './dates'
import { t } from './i18n'
import { getDeviceId } from './ops'
import { planMakeTask } from './noteOps'
import { keptRow, rowChange } from './resurface'
import { applyBatch } from './undo'
import type { ProposedChange } from './assistantTypes'

export type ResurfaceDecision = 'keep' | 'task' | 'shelve' | 'delete'

/** The result: the Undo notice's words and its entry. */
export interface Decided { label: string; undoId: string | null }

/** Writes one decision for the note; the note leaves today's queue. */
export async function decide(noteId: string, decision: ResurfaceDecision, today = logicalToday()): Promise<Decided> {
  const row = await db.resurface.get(noteId)
  const changes: ProposedChange[] = []
  let label: string
  if (decision === 'delete') {
    // One step beyond Shelve (#4167): to the Trash, restorable there and with Undo.
    const note = await db.notes.get(noteId)
    if (!note || note.deleted_at) throw new Error(t('This note no longer exists.'))
    changes.push({ entity: 'note', entityId: noteId, patch: { deleted_at: Date.now() }, base: { deleted_at: null } })
    changes.push(rowChange(noteId, row, { seen_day: today }))
    label = t('Moved to Trash')
  } else if (decision === 'shelve') {
    const note = await db.notes.get(noteId)
    if (!note || note.deleted_at) throw new Error(t('This note no longer exists.'))
    changes.push({ entity: 'note', entityId: noteId, patch: { shelved_at: Date.now() }, base: { shelved_at: note.shelved_at ?? null } })
    changes.push(rowChange(noteId, row, { seen_day: today }))
    label = t('Shelved')
  } else {
    const kept = keptRow(row, today)
    if (decision === 'task') changes.push(...await planMakeTask(noteId))
    changes.push(rowChange(noteId, row, { next_day: kept.next_day, step: kept.step, seen_day: kept.seen_day }))
    label = decision === 'task' ? t('Task made') : t('{days, plural, one {Back in # day} other {Back in # days}}', { days: kept.days })
  }
  await getDeviceId()
  const entry = await applyBatch(changes, { source: 'action', label })
  return { label, undoId: entry?.id ?? null }
}
