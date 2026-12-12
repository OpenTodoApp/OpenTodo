// Whether a note is on this device and out of the Trash (note-tasks D2): read on
// activation of a `note` origin, so task rows never subscribe to the notes.
import { db } from './db'

export async function noteIsLive(id: string): Promise<boolean> {
  const note = await db.notes.get(id)
  return !!note && !note.deleted_at
}
