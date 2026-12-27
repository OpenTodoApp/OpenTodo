// Subtasks follow their parent in Anytime (anytime-follows-parent), pinned by the
// vectors internal/inbox reads too.
import { describe, expect, it } from 'vitest'
import { heldBack } from './heldBack'
import vectors from './heldBack.vectors.json'

interface Row { id: string; parent_id?: string; start?: string; sector?: string; completed_at?: number; blocked?: boolean }
interface Vector { name: string; today: string; tasks: Row[]; task: string; held: boolean }

describe('heldBack (shared vectors with internal/inbox)', () => {
  for (const v of vectors as Vector[]) {
    it(v.name, () => {
      const byId = new Map(v.tasks.map((r) => [r.id, { ...r, parent_id: r.parent_id ?? null, start: r.start ?? null, completed_at: r.completed_at ?? null, deleted_at: null }]))
      expect(heldBack(byId.get(v.task)!, (id) => byId.get(id), v.today, (id) => !!byId.get(id)?.blocked)).toBe(v.held)
    })
  }
})
