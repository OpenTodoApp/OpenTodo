// @vitest-environment happy-dom
// Snooze until… (issue #3123): the fields start at the next full hour and refuse a moment already past.
import { describe, expect, it, vi } from 'vitest'
import { fromLocalParts, snoozeUntilStart } from '../lib/reminderTime'
import { click, render, waitFor } from '../ui/test-utils'
import SnoozeUntil from './SnoozeUntil'

describe('snoozeUntilStart', () => {
  it('is the next full hour, local time, across midnight too', () => {
    const at = new Date(2026, 11, 17, 16, 27).getTime()
    expect(snoozeUntilStart(at)).toEqual({ date: '2026-12-17', time: '17:00' })
    expect(snoozeUntilStart(new Date(2026, 11, 31, 23, 5).getTime())).toEqual({ date: '2027-01-01', time: '00:00' })
    expect(fromLocalParts('2026-12-17', '17:00')).toBe(new Date(2026, 11, 17, 17, 0).getTime())
  })
})

describe('SnoozeUntil', () => {
  const snooze = () => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === 'Snooze')!

  it('snoozes to the chosen moment', async () => {
    const onSnooze = vi.fn()
    const now = new Date(2026, 11, 17, 16, 27).getTime()
    const r = await render(<SnoozeUntil onSnooze={onSnooze} onCancel={() => {}} now={() => now} />)
    await click(snooze())
    await waitFor(() => onSnooze.mock.calls.length === 1, 'snoozed')
    expect(onSnooze).toHaveBeenCalledWith(new Date(2026, 11, 17, 17, 0).getTime())
    await r.unmount()
  })

  it('refuses a moment that has passed', async () => {
    const onSnooze = vi.fn()
    let now = new Date(2026, 11, 17, 16, 27).getTime()
    const r = await render(<SnoozeUntil onSnooze={onSnooze} onCancel={() => {}} now={() => now} />)
    now += 2 * 3_600_000
    await click(snooze())
    await waitFor(() => document.body.textContent?.includes('Pick a time after now.') ?? false, 'the error')
    expect(onSnooze).not.toHaveBeenCalled()
    await r.unmount()
  })
})
