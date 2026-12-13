// Resurface's queue and intervals (OpenSpec change notes-resurface, D2, D3).
import { describe, expect, it } from 'vitest'
import { dueNotes, keptRow, notesPerDay, todaysNotes } from './resurface'
import type { Note, Resurface } from './types'

const at = (iso: string) => Date.parse(`${iso}T12:00:00`)
const note = (id: string, changed: string, extra: Partial<Note> = {}): Note => ({
  id, title: id, description: '', project_id: null, labels: [], position: 0, created_at: at(changed), deleted_at: null,
  _clock: { title: { ts: at(changed), device: 'd' } }, ...extra,
}) as unknown as Note
const row = (id: string, r: Partial<Resurface>): [string, Resurface] => [id, { id, next_day: '', step: 0, seen_day: '', _clock: {}, ...r } as Resurface]
const today = '2026-12-12'

describe('the queue', () => {
  it('offers notes changed yesterday first, then the rest by due day', () => {
    const notes = [note('old', '2026-01-03'), note('kitchen', '2026-12-11'), note('kept', '2026-05-01'), note('fresh', today)]
    const rows = new Map([row('kept', { next_day: '2026-12-10', step: 1 })])
    expect(dueNotes(notes, rows, today).map((d) => d.note.id)).toEqual(['kitchen', 'old', 'kept'])
  })
  it('leaves out shelved, template, daily, deleted, not yet due and decided-today notes', () => {
    const notes = [
      note('shelved', '2026-11-01', { shelved_at: at('2026-11-02') }), note('template', '2026-11-01', { template: true }),
      note('daily', '2026-11-01', { day: '2026-11-01' }), note('gone', '2026-11-01', { deleted_at: at('2026-11-02') }),
      note('later', '2026-11-01'), note('done', '2026-11-01'), note('due', '2026-11-01'),
    ]
    const rows = new Map([row('later', { next_day: '2026-12-20' }), row('done', { next_day: '2026-12-01', seen_day: today })])
    expect(dueNotes(notes, rows, today).map((d) => d.note.id)).toEqual(['due'])
  })
  it('caps the day at notes per day less today\'s decisions', () => {
    const notes = Array.from({ length: 9 }, (_, i) => note(`n${i}`, '2026-10-01'))
    const rows = new Map([row('x', { seen_day: today, next_day: '2026-12-15' }), row('y', { seen_day: today, next_day: '2026-12-19' })])
    expect(todaysNotes(notes, rows, today, 5)).toHaveLength(3)
    expect(todaysNotes(notes, rows, today, 0)).toHaveLength(0)
  })
})

describe('Keep', () => {
  it('comes back after 3, then 7, 30 and 90 days', () => {
    let r: Resurface | undefined
    const days: number[] = []
    for (let i = 0; i < 5; i++) {
      const k = keptRow(r, today)
      days.push(k.days)
      r = { id: 'n', next_day: k.next_day, step: k.step, seen_day: k.seen_day, _clock: {} } as Resurface
    }
    expect(days).toEqual([3, 7, 30, 90, 90])
    expect(keptRow(undefined, today).next_day).toBe('2026-12-15')
  })
})

describe('notes per day', () => {
  it('reads 5 by default and outside 0 to 20, 0 as off', () => {
    expect(notesPerDay(null)).toBe(5)
    expect(notesPerDay({ notes_per_day: 0 })).toBe(0)
    expect(notesPerDay({ notes_per_day: 10 })).toBe(10)
    expect(notesPerDay({ notes_per_day: 99 })).toBe(5)
    expect(notesPerDay({ notes_per_day: 2.5 })).toBe(5)
  })
})
