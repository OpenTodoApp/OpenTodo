// @vitest-environment happy-dom
// The chips in the add bar (OpenSpec change bar-chips-inside): over the field, inside the bar,
// without the line that repeats the title; a list's quick add keeps both under the field.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { useDatabase } from '../../lib/db'
import { saveQuickAddSettings } from '../../lib/nlp/settings'
import { render, type, waitFor } from '../../ui/test-utils'
import { QuickAdd } from '../QuickAdd'

let n = 0
beforeEach(() => {
  localStorage.clear()
  useDatabase(`bar-chips-${Date.now()}-${n++}`)
  saveQuickAddSettings({ enabled: true, languages: null })
})

const field = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Add a task"]')!

describe('the chips in the add bar', () => {
  it('shows them inside the bar, before the field, without repeating the title', async () => {
    await render(<QuickAdd placeholder="Add a task" bar onAdd={() => {}} />)
    await type(field(), 'Call the plumber tomorrow')
    await waitFor(() => !!document.querySelector('#quick-add-preview [data-chip]') || !!document.querySelector('#quick-add-preview button'), 'chip shown')
    const preview = document.getElementById('quick-add-preview')!
    const surface = document.querySelector('.quick-add-surface')!
    expect(surface.contains(preview)).toBe(true)
    expect(preview.compareDocumentPosition(field()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.querySelector('[data-testid="quick-add-title"]')).toBeNull()
  })

  it('keeps them under the field with the title in a list', async () => {
    await render(<QuickAdd placeholder="Add a task" onAdd={() => {}} />)
    await type(field(), 'Call the plumber tomorrow')
    await waitFor(() => !!document.querySelector('[data-testid="quick-add-title"]'), 'title shown')
    expect(document.querySelector('.quick-add-surface')!.contains(document.getElementById('quick-add-preview'))).toBe(false)
  })
})
