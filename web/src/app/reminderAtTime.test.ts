// A typed time on a date-only due (OpenSpec change reminder-at-time): the chip reads the time,
// and the reminder fires at that time on the due day, also after the due moves.
import { describe, expect, it } from 'vitest'
import { parse } from '../lib/nlp/parse'
import { resolveReminder } from '../lib/nlp'
import { chipText } from './ParseChips'

const ctx = { today: '2026-12-31', now: '14:43', languages: ['en'], projects: [] }
const chipOf = (line: string) => {
  const p = parse(line, ctx)
  const chip = p.chips.find((c) => c.kind === 'reminder')!
  return chipText(chip, [], [], { due: p.due ?? null, datedByPhrase: true })
}

describe('a reminder time on a date-only due', () => {
  it('reads the time, not hours after', () => {
    expect(chipOf('Call the tax office on 2 Jan 2027 remind me at 14:00')).toBe('Remind at 14:00')
  })

  it('names the day when it is not the due day', () => {
    expect(chipOf('Call the tax office on 2 Jan 2027 remind me 1 Jan at 18:00')).toMatch(/^Remind .*1.*, 18:00$/)
  })

  it('keeps the offset words for an offset', () => {
    expect(chipOf('Call the tax office on 2 Jan 2027 remind me 1 hour before')).toBe('1 hour before')
  })

  it('fires at 14:00 on the due day: 5 hours after the 09:00 anchor, which moves with the due', () => {
    const r = resolveReminder({ kind: 'moment', date: null, time: '14:00' }, { date: '2027-01-02' }, ctx.today, ctx.now)
    expect(r).toEqual({ kind: 'relative', offsetMinutes: 300 })
  })
})
