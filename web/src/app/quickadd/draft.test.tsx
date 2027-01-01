// @vitest-environment happy-dom
// Quick add draft persistence (#2707): preserves typed text, notes, and
// dismissed chips across unmounts and reloads, and clears on submit or discard.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { saveQuickAddSettings } from '../../lib/nlp/settings'
import { resetDeviceId } from '../../lib/ops'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import { QuickAdd } from '../QuickAdd'
import { QuickAddSheet } from '../QuickAddSheet'
import { QUICK_ADD_DRAFT_KEYS, readQuickAddDraft, writeQuickAddDraft } from './draft'

let n = 0
beforeEach(async () => {
  localStorage.clear()
  useDatabase(`quick-add-draft-${Date.now()}-${n++}`)
  resetDeviceId()
  await db.meta.put({ key: 'userId', value: 'u-draft' })
  saveQuickAddSettings({ enabled: true, languages: null })
})

afterEach(() => {
  localStorage.clear()
  saveQuickAddSettings({ enabled: true, languages: null })
})

const field = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Add a task"]')
const notesField = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Notes"]')

describe('quick add draft storage', () => {
  it('ignores malformed JSON and clears the key when both text and notes are empty', () => {
    localStorage.setItem(QUICK_ADD_DRAFT_KEYS.list, '{bad json')
    expect(readQuickAddDraft(QUICK_ADD_DRAFT_KEYS.list)).toBeNull()

    writeQuickAddDraft(QUICK_ADD_DRAFT_KEYS.list, { value: 'Call Sam', notes: 'Ask about Friday' })
    expect(readQuickAddDraft(QUICK_ADD_DRAFT_KEYS.list)).toEqual({
      value: 'Call Sam',
      notes: 'Ask about Friday',
      dismissed: [],
    })

    writeQuickAddDraft(QUICK_ADD_DRAFT_KEYS.list, { value: '', notes: null })
    expect(localStorage.getItem(QUICK_ADD_DRAFT_KEYS.list)).toBeNull()
  })
})

describe('QuickAdd draft persistence (#2707)', () => {
  it('restores typed text, notes, and dismissed chips after unmount/remount and clears on submit', async () => {
    const onAdd = vi.fn()
    const first = await render(<QuickAdd placeholder="Add a task" draftKey={QUICK_ADD_DRAFT_KEYS.list} onAdd={onAdd} />)

    await type(field()!, 'Call Sam tomorrow')
    await waitFor(() => !!document.querySelector('[data-chip="due"]'), 'due chip appears')

    // Dismiss the recognised "tomorrow" chip so it stays plain text.
    const dismissBtn = document.querySelector<HTMLButtonElement>('[data-chip="due"] button[data-chip-dismiss]')!
    await click(dismissBtn)
    await waitFor(() => !document.querySelector('[data-chip="due"]'), 'due chip dismissed')

    // Open notes with Shift+Enter and type a note.
    await act(async () => {
      field()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }))
    })
    await waitFor(() => !!notesField(), 'notes field opens')
    await type(notesField()!, 'Check schedule first')

    // Simulate navigating to a view without QuickAdd (unmount).
    await first.unmount()

    // Simulate returning (remount).
    const second = await render(<QuickAdd placeholder="Add a task" draftKey={QUICK_ADD_DRAFT_KEYS.list} onAdd={onAdd} />)
    expect(field()!.value).toBe('Call Sam tomorrow')
    expect(notesField()!.value).toBe('Check schedule first')
    expect(document.querySelector('[data-chip="due"]')).toBeNull()

    // Submitting clears the field and removes the stored draft.
    await act(async () => { field()!.form!.requestSubmit() })
    await waitFor(() => onAdd.mock.calls.length === 1, 'task submitted')
    expect(onAdd).toHaveBeenCalledWith({ title: 'Call Sam tomorrow', description: 'Check schedule first' })
    expect(field()!.value).toBe('')
    expect(notesField()).toBeNull()
    expect(localStorage.getItem(QUICK_ADD_DRAFT_KEYS.list)).toBeNull()
    await second.unmount()
  })

  it('clears the stored draft when the user deletes all text', async () => {
    const r = await render(<QuickAdd placeholder="Add a task" draftKey={QUICK_ADD_DRAFT_KEYS.list} onAdd={vi.fn()} />)
    await type(field()!, 'Temporary')
    expect(readQuickAddDraft(QUICK_ADD_DRAFT_KEYS.list)?.value).toBe('Temporary')

    await type(field()!, '')
    expect(localStorage.getItem(QUICK_ADD_DRAFT_KEYS.list)).toBeNull()
    await r.unmount()
  })

  it('prefers initialValue over any stored draft', async () => {
    writeQuickAddDraft(QUICK_ADD_DRAFT_KEYS.sheet, { value: 'Old draft' })
    const r = await render(<QuickAdd placeholder="Add a task" draftKey={QUICK_ADD_DRAFT_KEYS.sheet} initialValue="Shared link" onAdd={vi.fn()} />)
    expect(field()!.value).toBe('Shared link')
    await r.unmount()
  })

  it('preserves the QuickAddSheet draft when dismissed and reopened without submitting', async () => {
    const onClose = vi.fn()
    const anchor = { current: document.createElement('button') }
    const r = await render(<QuickAddSheet open onClose={onClose} anchor={anchor} route={{ view: 'inbox' }} />)
    await waitFor(() => !!field())
    await type(field()!, 'Draft in sheet')

    // Dismiss the sheet without submitting.
    await key(field()!, 'Escape')
    expect(onClose).toHaveBeenCalled()
    await r.rerender(<QuickAddSheet open={false} onClose={onClose} anchor={anchor} route={{ view: 'inbox' }} />)
    await waitFor(() => !field())

    // Reopen the sheet: draft is restored.
    await r.rerender(<QuickAddSheet open onClose={onClose} anchor={anchor} route={{ view: 'inbox' }} />)
    await waitFor(() => !!field())
    expect(field()!.value).toBe('Draft in sheet')

    await r.unmount()
  })
})
