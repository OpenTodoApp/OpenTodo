// @vitest-environment happy-dom
// "Date for N tasks" (OpenSpec change date-dialog-calendar): the month calendar shows
// under the focused field at once, on the tasks' shared date or else today's month,
// and both typing and picking a day set the date.
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setDateTime } from '../../lib/dates'
import { KEYBOARD_ATTR } from '../../lib/keyboardLikely'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import { DateForTasks, sharedDate } from './DateForTasksDialog'

const SYS = { order: 'MD' as const, hour12: true, weekStart: 1 }
const dm24 = () => setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, SYS)
afterEach(() => {
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
  vi.unstubAllGlobals()
  document.documentElement.removeAttribute(KEYBOARD_ATTR)
})

const grid = () => document.querySelector<HTMLElement>('[role="grid"]')
const field = () => document.querySelector<HTMLInputElement>('[data-overlay] input')!
const day = (iso: string) => document.querySelector<HTMLButtonElement>(`[data-date="${iso}"]`)!
const heading = () => document.getElementById(grid()!.getAttribute('aria-labelledby')!)!.textContent

async function open(date: string | null, n = 1) {
  dm24()
  const onPick = vi.fn()
  const onClose = vi.fn()
  const r = await render(<DateForTasks n={n} date={date} onPick={onPick} onClose={onClose} />)
  await waitFor(() => !!grid(), 'the calendar')
  return { onPick, onClose, r }
}

describe('sharedDate', () => {
  it('is the date every task has, else null', () => {
    const today = '2026-10-14'
    expect(sharedDate([{ due: { date: '2026-10-21' } }, { due: { date: '2026-10-21', time: '09:00' } }], today)).toBe('2026-10-21')
    expect(sharedDate([{ due: { date: '2026-10-21' } }, { due: { date: '2026-10-22' } }], today)).toBeNull()
    expect(sharedDate([{ due: { date: '2026-10-21' } }, { due: null }], today)).toBeNull()
    expect(sharedDate([{ due: null }], today)).toBeNull()
    expect(sharedDate([], today)).toBeNull()
  })

  it('a shared date before today opens on today’s month instead (Earlier)', () => {
    expect(sharedDate([{ due: { date: '2026-10-10' } }], '2026-10-14')).toBeNull()
    expect(sharedDate([{ due: { date: '2026-10-14' } }], '2026-10-14')).toBe('2026-10-14')
  })
})

describe('Date for N tasks', () => {
  it('opens with the calendar shown under the focused field, on the task’s month with its day selected', async () => {
    const { r } = await open('2026-03-12')
    expect(document.activeElement).toBe(field())
    expect(field().value).toBe('12/03/2026')
    expect(document.querySelector('[aria-label="Open calendar"]')).toBeNull()
    expect(heading()).toMatch(/March 2026/)
    expect(day('2026-03-12').closest('[role="gridcell"]')!.getAttribute('aria-selected')).toBe('true')
    await r.unmount()
  })

  it('without a shared date opens on today’s month, nothing selected', async () => {
    const { r } = await open(null, 3)
    expect(document.querySelector('[data-overlay]')!.textContent).toMatch(/Date for 3 tasks/)
    expect(field().value).toBe('')
    expect(document.querySelector('[aria-current="date"]')).not.toBeNull()
    expect(document.querySelector('[aria-selected="true"]')).toBeNull()
    await r.unmount()
  })

  it('a picked day sets the date and closes', async () => {
    const { onPick, onClose, r } = await open('2026-03-12')
    await click(day('2026-03-20'))
    expect(onPick).toHaveBeenCalledWith('2026-03-20')
    expect(onClose).toHaveBeenCalled()
    await r.unmount()
  })

  it('the shared day picked again closes without a write', async () => {
    const { onPick, onClose, r } = await open('2026-03-12')
    await click(day('2026-03-12'))
    expect(onPick).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
    await r.unmount()
  })

  it('a typed date sets it; an emptied field does nothing', async () => {
    const { onPick, onClose, r } = await open('2026-03-12')
    await type(field(), '')
    await key(field(), 'Enter')
    expect(onClose).not.toHaveBeenCalled()
    await type(field(), '2026-04-02')
    await key(field(), 'Enter')
    expect(onPick).toHaveBeenCalledWith('2026-04-02')
    await r.unmount()
  })

  it('typed "fri", then a clicked 24 Oct: the clicked day is picked', async () => {
    const { onPick, onClose, r } = await open('2026-10-21')
    await type(field(), 'fri')
    // A pointer on the month leaves focus in the field, so the field never blurs before the click.
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    await act(async () => { day('2026-10-24').dispatchEvent(down) })
    expect(down.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(field())
    await click(day('2026-10-24'))
    expect(onPick.mock.calls).toEqual([['2026-10-24']])
    expect(onClose).toHaveBeenCalledTimes(1)
    await r.unmount()
  })

  it('Tab from a typed field into the calendar keeps the dialog open; leaving both commits the text', async () => {
    const { onPick, onClose, r } = await open('2026-10-21')
    await type(field(), '2026-11-05')
    await act(async () => { day('2026-10-21').focus() })
    expect(onClose).not.toHaveBeenCalled()
    expect(onPick).not.toHaveBeenCalled()
    await act(async () => { document.querySelector<HTMLElement>('[data-overlay-close]')!.focus() })
    expect(onPick).toHaveBeenCalledWith('2026-11-05')
    await r.unmount()
  })

  it('Alt+Down moves focus from the field to the calendar, whose arrows and Enter pick', async () => {
    const { onPick, r } = await open('2026-03-12')
    await key(field(), 'ArrowDown', { altKey: true })
    const focused = () => document.activeElement as HTMLElement
    expect(focused().dataset.date).toBe('2026-03-12')
    await key(focused(), 'ArrowDown')
    await key(focused(), 'Enter')
    expect(onPick).toHaveBeenCalledWith('2026-03-19')
    await r.unmount()
  })

  it('on a touch-only device the field waits for a tap, so its keyboard does not cover the calendar', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: false, media: q,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
    }))
    const { r } = await open('2026-03-12')
    expect(document.activeElement).not.toBe(field())
    expect(document.querySelector('[data-overlay]')!.contains(document.activeElement)).toBe(true)
    await r.unmount()
  })

  it('has no serious accessibility violations', async () => {
    const axe = (await import('axe-core')).default
    const { r } = await open('2026-03-12')
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.passes.some((p) => p.id === 'aria-required-children')).toBe(true)
    const serious = res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
    await r.unmount()
  })
})
