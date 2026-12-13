// "A year of notes" (notes-statistics D1, D2): what counts, on which logical day.
import { describe, expect, it } from 'vitest'
import { notesHeatmap, type NoteLike } from './notesHeatmap'

const at = (d: number, h = 10) => new Date(2026, 9, d, h).getTime()
const note = (o: Partial<NoteLike>): NoteLike => ({ title: '', description: 'text', project_id: null, created_at: at(13), deleted_at: null, ...o })
const opts = { today: '2026-10-14', weekStart: 1, dayStart: 0, deletedProjects: new Set(['gone']), shared: new Set(['team']) }
const countOn = (h: ReturnType<typeof notesHeatmap>, date: string) => h.weeks.flat().find((c) => c?.date === date)?.count ?? 0

describe('notesHeatmap', () => {
  it('counts notes written per day, with the busiest day and the total', () => {
    const h = notesHeatmap([note({}), note({ title: 'Plan' }), note({ created_at: at(14), project_id: 'mine' })], opts)
    expect(countOn(h, '2026-10-13')).toBe(2)
    expect(countOn(h, '2026-10-14')).toBe(1)
    expect(h.total).toBe(3)
    expect(h.busiest?.date).toBe('2026-10-13')
  })

  it('leaves out templates, the Trash, empty notes, shared and trashed projects; a shelved note counts', () => {
    const h = notesHeatmap([
      note({ template: true }), note({ deleted_at: at(14) }), note({ description: '  ' }),
      note({ project_id: 'team' }), note({ project_id: 'gone' }),
    ], opts)
    expect(h.total).toBe(0)
    expect(h.busiest).toBeNull()
    expect(notesHeatmap([{ ...note({}), shelved_at: at(14) } as NoteLike], opts).total).toBe(1)
  })

  it('counts on the logical day when the day starts later', () => {
    const h = notesHeatmap([note({ created_at: at(14, 2) })], { ...opts, dayStart: 4 * 60 })
    expect(countOn(h, '2026-10-13')).toBe(1)
  })
})
