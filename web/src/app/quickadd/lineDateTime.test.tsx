// @vitest-environment happy-dom
// The time field of quick add's date picker follows the Time format preference.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { saveQuickAddSettings } from '../../lib/nlp/settings'
import { resetDeviceId } from '../../lib/ops'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import { QuickAdd } from '../QuickAdd'

beforeEach(async () => {
  useDatabase(`line-date-time-${Date.now()}`)
  resetDeviceId()
  await db.meta.put({ key: 'userId', value: 'u-ana' })
  saveQuickAddSettings({ enabled: true, languages: null })
})
afterEach(() => { saveQuickAddSettings({ enabled: true, languages: null }) })

const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const field = () => q<HTMLTextAreaElement>('textarea[aria-label="Add a task"]')!
const time = () => q<HTMLInputElement>('[data-line-date-picker] input[role="combobox"]')!

describe('the time field of quick add', () => {
  it('is not the browser time input, and picking from its list keeps the picker open', async () => {
    const onAdd = vi.fn()
    const r = await render(<QuickAdd layout="line" placeholder="Add a task" projects={[]} labels={[]} onAdd={onAdd} />)
    await type(field(), 'Buy primer')
    await click(q('[data-quick-add-calendar]')!)
    await waitFor(() => !!time(), 'the time field')
    expect(q('[data-line-date-picker] input[type="time"]')).toBeNull()
    await act(async () => { time().focus() })
    await key(time(), 'ArrowDown')
    await waitFor(() => !!q('[role="listbox"] [role="option"]'), 'the times')
    const option = q('[role="listbox"] [data-index="62"]')!
    await act(async () => {
      option.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
      option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    })
    await click(option)
    await waitFor(() => /15:30|3:30/.test(field().value), 'the time written into the line')
    expect(q('[data-line-date-picker]')).not.toBeNull()
    await r.unmount()
  })
})
