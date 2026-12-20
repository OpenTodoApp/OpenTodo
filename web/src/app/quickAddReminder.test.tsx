// @vitest-environment happy-dom
// The reminder tool of quick add (OpenSpec change quick-add-reminder, issue #3059): the bell
// after the date tool opens one row of presets on the phone's sheet and beside a list's line;
// a pick writes reminder words into the line, which the parser reads back as the reminder.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { saveQuickAddSettings } from '../lib/nlp/settings'
import { resetDeviceId } from '../lib/ops'
import { click, render, type, waitFor } from '../ui/test-utils'
import { QuickAdd } from './QuickAdd'

let n = 0
beforeEach(async () => {
  useDatabase(`quick-add-reminder-${Date.now()}-${n++}`)
  resetDeviceId()
  await db.meta.put({ key: 'userId', value: 'u-ana' })
  saveQuickAddSettings({ enabled: true, languages: null })
})

const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const field = () => q<HTMLTextAreaElement>('textarea[aria-label="Add a task"]')!
const choices = () => [...document.querySelectorAll<HTMLElement>('[data-reminder-choice]')].map((b) => b.textContent)

describe('the reminder tool in quick add', () => {
  it('the phone sheet: a preset writes its words, the chip appears, the task gets the reminder', async () => {
    const onAdd = vi.fn()
    const r = await render(<QuickAdd layout="sheet" placeholder="Add a task" onAdd={onAdd} />)
    await type(field(), 'Call the plumber tomorrow 17:00')
    const bell = () => q<HTMLButtonElement>('[data-sheet-tool="reminder"]')!
    expect(bell().getAttribute('aria-expanded')).toBe('false')
    await click(bell())
    await waitFor(() => !!q('[data-line-reminder-picker]'), 'the presets')
    expect(choices()).toEqual(['At due time', '15 min before', '1 hour before', '1 day before', 'Tomorrow 09:00', 'Custom…'])
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    q('[data-reminder-choice="offset-60"]')!.dispatchEvent(down)
    expect(down.defaultPrevented).toBe(true)
    await click(q('[data-reminder-choice="offset-60"]')!)
    await waitFor(() => field().value === 'Call the plumber tomorrow 17:00 remind me 1 hour before', 'the words in the line')
    await waitFor(() => q('[data-sheet-chip="reminder"]')?.textContent?.includes('1 hour before') ?? false, 'the reminder chip')
    expect(q('[data-line-reminder-picker]')).toBeNull()
    await waitFor(() => document.activeElement === field(), 'the field focused')
    await act(async () => { field().form!.requestSubmit() })
    await waitFor(() => onAdd.mock.calls.length > 0, 'the task added')
    expect(onAdd.mock.calls[0][0].title).toBe('Call the plumber')
    expect(onAdd.mock.calls[0][0].reminders).toEqual([{ kind: 'offset', minutes: -60 }])
    await r.unmount()
  })

  it('the phone sheet: without a due only the moment is offered; Custom… starts the words; the date tool closes it', async () => {
    const r = await render(<QuickAdd layout="sheet" placeholder="Add a task" onAdd={vi.fn()} />)
    await type(field(), 'Call the plumber')
    await click(q('[data-sheet-tool="reminder"]')!)
    await waitFor(() => !!q('[data-line-reminder-picker]'), 'the presets')
    expect(choices()).toEqual(['Tomorrow 09:00', 'Custom…'])
    await click(q('[data-sheet-tool="when"]')!)
    await waitFor(() => !q('[data-line-reminder-picker]') && !!q('[data-line-date-picker]'), 'the date picker instead')
    await click(q('[data-sheet-tool="reminder"]')!)
    await waitFor(() => !!q('[data-line-reminder-picker]') && !q('[data-line-date-picker]'), 'the presets instead')
    await click(q('[data-reminder-choice="custom"]')!)
    await waitFor(() => field().value === 'Call the plumber remind me ', 'the reminder word')
    await r.unmount()
  })

  it('a list: the bell beside the calendar opens the presets; a preset on the line is marked and not written twice', async () => {
    const r = await render(<QuickAdd layout="line" placeholder="Add a task" onAdd={vi.fn()} />)
    await type(field(), 'Call the plumber tomorrow 17:00 remind me at due time')
    const bell = () => q<HTMLButtonElement>('[data-quick-add-reminder]')!
    expect(bell().hasAttribute('data-set')).toBe(true)
    await click(bell())
    await waitFor(() => !!q('[data-line-reminder-picker]'), 'the presets')
    expect(q('[data-reminder-choice="offset0"]')!.getAttribute('aria-pressed')).toBe('true')
    await click(q('[data-reminder-choice="offset0"]')!)
    await waitFor(() => !q('[data-line-reminder-picker]'), 'closed')
    expect(field().value).toBe('Call the plumber tomorrow 17:00 remind me at due time')
    await r.unmount()
  })
})
