import { afterEach, describe, expect, it } from 'vitest'
import { applyCatalog } from './i18n/catalog'
import { reminderBody, tinyText } from './reminderBody'

describe('reminder notification body (arabic-rtl D5)', () => {
  afterEach(() => applyCatalog('en', 'en', {}))

  it('isolates the tiny version on the page but not in the notification', () => {
    applyCatalog('ar', 'ar', { '{tiny} is enough': '{tiny} يكفي' })
    const task = { habit: true, habit_tiny: 'one page', due: null }
    expect(tinyText(task)).toBe('⁨One page⁩ يكفي')
    expect(reminderBody(task, 0)).toBe('One page يكفي')
  })

  it('a tiny version still encrypted gives way to the due', () => {
    const task = { habit: true, habit_tiny: 'enc:v1:dGlueQ', due: { date: '2026-11-03', time: '14:00' } }
    expect(reminderBody(task, new Date(2026, 10, 3, 14, 0).getTime())).toBe('Today 14:00')
  })

  // #3002: one due time (14:00), reminders at 14:00, 17:00 and 21:00.
  it('a habit names each reminder\'s own time; a task names its due', () => {
    const at = (h: number) => new Date(2026, 10, 3, h, 0).getTime()
    const habit = { habit: true, habit_tiny: '', due: { date: '2026-11-03', time: '14:00' } }
    expect(reminderBody(habit, at(14))).toBe('Today 14:00')
    expect(reminderBody(habit, at(17))).toBe('Today 17:00')
    expect(reminderBody(habit, at(21))).toBe('Today 21:00')
    expect(reminderBody({ ...habit, habit: false }, at(17))).toBe('Today 14:00')
    expect(reminderBody({ ...habit, due: { date: '2026-11-03' } }, at(17))).toBe('Today')
  })
})
