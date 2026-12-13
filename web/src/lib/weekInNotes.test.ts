// The week's notes and the text sent about them (OpenSpec change week-in-notes, D1, D2).
import { describe, expect, it } from 'vitest'
import type { Note } from './types'
import { MAX_NOTE_CHARS, MAX_WEEK_CHARS, weekNotes, weekPaste, weekRange } from './weekInNotes'

const at = (iso: string) => Date.parse(`${iso}T12:00:00`)
const note = (id: string, changed: string, extra: Partial<Note> = {}): Note => ({
  id, title: id, description: `About ${id}`, project_id: null, labels: [], position: 0, created_at: at(changed), deleted_at: null,
  _clock: { description: { ts: at(changed), device: 'd' } }, ...extra,
}) as unknown as Note
const today = '2026-12-12'

describe('the week', () => {
  it('takes live notes changed in the last seven days, newest first, daily notes too', () => {
    const notes = [
      note('monday', '2026-12-07'), note('friday', '2026-12-11'), note('daily', '2026-12-09', { day: '2026-12-09' }),
      note('first', '2026-12-06'), note('older', '2026-12-05'), note('shelved', '2026-12-10', { shelved_at: at('2026-12-10') }),
      note('template', '2026-12-10', { template: true }), note('gone', '2026-12-10', { deleted_at: at('2026-12-10') }),
      note('empty', '2026-12-10', { title: '', description: '' }),
    ]
    expect(weekNotes(notes, today).map((n) => n.id)).toEqual(['friday', 'daily', 'monday', 'first'])
    expect(weekRange(today)).toEqual({ from: '2026-12-06', to: today })
  })
})

describe('the pasted text', () => {
  it('puts each note under its title and link', () => {
    expect(weekPaste([note('kitchen', today), note('x', today, { title: '' })], 'Untitled note'))
      .toBe('## kitchen (?note=kitchen)\nAbout kitchen\n\n## Untitled note (?note=x)\nAbout x')
  })
  it('cuts a long note and leaves out notes past the limit', () => {
    const long = 'w'.repeat(MAX_NOTE_CHARS + 50)
    const notes = Array.from({ length: Math.ceil(MAX_WEEK_CHARS / MAX_NOTE_CHARS) + 2 }, (_, i) => note(`n${i}`, today, { description: long }))
    const text = weekPaste(notes, 'Untitled note')
    expect(text.length).toBeLessThanOrEqual(MAX_WEEK_CHARS + 40)
    expect(text).toContain(`${'w'.repeat(10)}…`)
    expect(text).toMatch(/\(\d+ more notes left out\.\)$/)
  })
})
