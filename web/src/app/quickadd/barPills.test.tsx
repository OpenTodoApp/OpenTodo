// @vitest-environment happy-dom
// The pills over the add bar (OpenSpec change bottom-bar, "Suggestions over the add bar"):
// offered after a pause, announced politely, taken with Tab, written only when the task is added.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { saveQuickAddSettings } from '../../lib/nlp/settings'
import { resetDeviceId } from '../../lib/ops'
import { key, render, type, waitFor } from '../../ui/test-utils'
import { QuickAdd } from '../QuickAdd'

let n = 0
beforeEach(async () => {
  localStorage.clear()
  useDatabase(`bar-pills-${Date.now()}-${n++}`)
  resetDeviceId()
  await db.meta.put({ key: 'userId', value: 'u-bar' })
  saveQuickAddSettings({ enabled: true, languages: null })
})

const field = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Add a task"]')!
const pills = () => document.querySelector('[data-bar-suggestions]')

describe('the pills over the add bar', () => {
  it('offers waiting on someone in a polite group, takes it with Tab and writes it with the task', async () => {
    const onAdd = vi.fn()
    await render(<QuickAdd placeholder="Add a task" bar onAdd={onAdd} />)
    await type(field(), 'Waiting for Marco to send the plan')
    await waitFor(() => !!document.querySelector('[data-offer="waiting"]'), 'waiting pill offered')
    expect(pills()?.getAttribute('role')).toBe('group')
    expect(pills()?.getAttribute('aria-live')).toBe('polite')
    expect(field().value).toBe('Waiting for Marco to send the plan')

    await key(field(), 'Tab')
    await waitFor(() => !!document.querySelector('[data-taken="waiting"]'), 'waiting pill taken')
    expect(field().value).toBe('Waiting for Marco to send the plan')

    await key(field(), 'Enter')
    await waitFor(() => onAdd.mock.calls.length > 0, 'task added')
    expect(onAdd.mock.calls[0][0]).toMatchObject({ waiting_on: 'Marco' })
    await waitFor(() => !pills(), 'pills cleared after adding')
  })

  it('takes the tint of the project the line names, and none for a grey one', async () => {
    const projects = [{ id: 'garden', name: 'Garden', parent_id: null, color: '#16a34a' }, { id: 'misc', name: 'Misc', parent_id: null, color: '#808080' }]
    await render(<QuickAdd placeholder="Add a task" bar projects={projects} onAdd={vi.fn()} />)
    const surface = () => field().closest<HTMLElement>('.quick-add-surface')!
    expect(surface().style.getPropertyValue('--bar-tint')).toBe('')
    await type(field(), 'Plant tulips #Garden')
    await waitFor(() => !!document.querySelector('[data-chip="project"]'), 'project chip')
    expect(surface().style.getPropertyValue('--bar-tint')).toBe('var(--ot-hue-green-solid)')
    await type(field(), 'Sort the shed #Misc')
    await waitFor(() => surface().style.getPropertyValue('--bar-tint') === '', 'no tint for a grey project')
  })
})
