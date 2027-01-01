// Resurface's decisions (OpenSpec change notes-resurface D3, #4167): Delete moves the
// note to the Trash in one batch with the queue row, and one Undo brings both back.
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { getDeviceId, resetDeviceId } from './ops'
import { createNote } from './noteOps'
import { decide } from './resurfaceOps'
import { undoBatch } from './undo'

let run = 0
beforeEach(async () => {
  run++
  useDatabase(`resurfaceops-${run}`)
  resetDeviceId()
  await getDeviceId()
})

describe('Resurface decisions', () => {
  it('Delete moves the note to the Trash and marks it seen today; Undo restores it', async () => {
    const id = await createNote({ title: 'A clip I no longer want' })
    const r = await decide(id, 'delete', '2027-01-01')
    expect((await db.notes.get(id))!.deleted_at).not.toBeNull()
    expect((await db.resurface.get(id))?.seen_day).toBe('2027-01-01')
    await undoBatch(r.undoId!)
    expect((await db.notes.get(id))!.deleted_at).toBeNull()
  })

  it('Delete refuses a note already in the Trash', async () => {
    const id = await createNote({ title: 'Gone' })
    await decide(id, 'delete')
    await expect(decide(id, 'delete')).rejects.toThrow()
  })
})
