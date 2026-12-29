// The date an offset reminder counts from (subtask-reminders-follow-parent), pinned by the
// vectors internal/zoned reads too.
import { describe, expect, it } from 'vitest'
import { readSource } from './reminderSource'
import type { Task } from './types'
import vectors from './reminderSource.vectors.json'

interface Row { id: string; parent_id?: string; due?: string; deadline?: string; completed_at?: number }
interface Vector { name: string; tasks: Row[]; task: string; kind: 'relative' | 'deadline'; source: string | null }

describe('reminderSource (shared vectors with internal/zoned)', () => {
  for (const v of vectors as Vector[]) {
    it(v.name, async () => {
      const byId = new Map(v.tasks.map((r) => [r.id, { id: r.id, parent_id: r.parent_id ?? null, due: r.due ? { date: r.due } : null, deadline: r.deadline ?? null } as Task]))
      const reader = { task: async (id: string) => byId.get(id), children: async () => [] }
      expect((await readSource(byId.get(v.task)!, v.kind, reader))?.id ?? null).toBe(v.source)
    })
  }
})
