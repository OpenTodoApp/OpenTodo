import { describe, expect, it } from 'vitest'
import { reminderPhrase, reminderWord, withReminder } from './lineReminder'
import { parse, type ParseContext } from './parse'
import type { ReminderPhrase } from './reminders'

// Saturday 21 November 2026.
const ctx = (languages: string[]): ParseContext => ({ today: '2026-11-21', languages, projects: [] })
const PRESETS: ReminderPhrase[] = [
  { kind: 'offset', minutes: 0 }, { kind: 'offset', minutes: -15 }, { kind: 'offset', minutes: -60 }, { kind: 'offset', minutes: -1440 },
  { kind: 'moment', date: '2026-11-22', time: '09:00' },
]

describe('reminderPhrase', () => {
  it('words a reminder in the line language', () => {
    expect(PRESETS.map((r) => reminderPhrase(r, ctx(['en'])))).toEqual([
      'remind me at due time', 'remind me 15 minutes before', 'remind me 1 hour before', 'remind me 1 day before', 'remind me tomorrow 09:00',
    ])
    expect(reminderPhrase({ kind: 'offset', minutes: -60 }, ctx(['de']))).toBe('erinnere mich 1 Stunde vorher')
    expect(reminderPhrase({ kind: 'offset', minutes: -15 }, ctx(['pl']))).toBe('przypomnij mi 15 minut wcześniej')
    expect(reminderPhrase({ kind: 'offset', minutes: -15 }, ctx(['ru']))).toBe('напомнить мне 15 минут заранее')
    expect(reminderPhrase({ kind: 'offset', minutes: -15 }, ctx(['da']))).toBe('mind mig 15 minutter før')
  })

  it('falls back to English where the language has no words for it', () => {
    expect(reminderPhrase({ kind: 'offset', minutes: 0 }, ctx(['lv']))).toBe('remind me at due time')
  })

  it('reads back as the picked reminder after a dated line in every bundled language', () => {
    for (const lang of ['en', 'de', 'fr', 'it', 'es', 'pt', 'nl', 'tr', 'pl', 'ru', 'lv', 'da']) {
      for (const r of PRESETS) {
        const c = ctx([lang])
        const line = withReminder('Call 2026-11-22 17:00', [], r, c)
        const p = parse(line, c)
        expect({ lang, title: p.title, due: p.due, reminders: p.reminders }).toEqual({ lang, title: 'Call', due: { date: '2026-11-22', time: '17:00' }, reminders: [r] })
      }
    }
  })
})

describe('withReminder', () => {
  const hour: ReminderPhrase = { kind: 'offset', minutes: -60 }
  it('appends the words and keeps the reminders on the line', () => {
    expect(withReminder('Call the plumber tomorrow 17:00', [], hour, ctx(['en']))).toBe('Call the plumber tomorrow 17:00 remind me 1 hour before')
    const two = withReminder('Call tomorrow 17:00 remind me at due time ', [{ kind: 'offset', minutes: 0 }], hour, ctx(['en']))
    expect(two).toBe('Call tomorrow 17:00 remind me at due time remind me 1 hour before')
    expect(parse(two, ctx(['en'])).reminders).toEqual([{ kind: 'offset', minutes: 0 }, hour])
  })

  it('leaves the line as it is when it has that reminder', () => {
    expect(withReminder('Call tomorrow 17:00 remind me 1 hour before', [hour], hour, ctx(['en']))).toBe('Call tomorrow 17:00 remind me 1 hour before')
  })

  it('words an empty line on its own', () => {
    expect(withReminder('', [], PRESETS[4], ctx(['en']))).toBe('remind me tomorrow 09:00')
  })

  it('starts a phrase by hand with the line language reminder word', () => {
    expect(reminderWord(ctx(['de-DE']))).toBe('erinnere mich')
    expect(reminderWord(ctx(['ja']))).toBe('remind me')
  })
})
