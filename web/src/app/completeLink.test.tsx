// @vitest-environment happy-dom
// A complete link (OpenSpec change complete-link, #2991): the app asks before it completes.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { pendingCompleteLink } from '../lib/shellActions'
import { click, render, waitFor } from '../ui/test-utils'
import CompleteLinkConfirm from './CompleteLinkConfirm'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})
afterEach(() => pendingCompleteLink.set(null))

const dialog = () => document.querySelector('[data-testid="complete-link"]')

describe('CompleteLinkConfirm', () => {
  it('names the task and completes it only on Complete', async () => {
    const id = await createTask({ title: 'Empty the bins' })
    pendingCompleteLink.set(id)
    await render(<CompleteLinkConfirm id={id} />)
    await waitFor(() => !!document.querySelector('[data-complete-link-title]'), 'the question')
    expect(document.querySelector('[data-complete-link-title]')!.textContent).toBe('Empty the bins')
    expect((await db.tasks.get(id))!.completed_at).toBeNull()
    await click(document.querySelector('[data-complete-link-confirm]')!)
    await waitFor(async () => (await db.tasks.get(id))!.completed_at != null, 'the completion')
    expect(pendingCompleteLink.get()).toBeNull()
  })

  it('Cancel writes nothing', async () => {
    const id = await createTask({ title: 'Empty the bins' })
    pendingCompleteLink.set(id)
    await render(<CompleteLinkConfirm id={id} />)
    await waitFor(() => !!dialog(), 'the question')
    await click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!)
    expect(pendingCompleteLink.get()).toBeNull()
    expect((await db.tasks.get(id))!.completed_at).toBeNull()
  })

  it('a task this device does not have gets Close alone', async () => {
    pendingCompleteLink.set('gone')
    await render(<CompleteLinkConfirm id="gone" />)
    await waitFor(() => !!document.querySelector('[data-complete-link-why]'), 'the reason')
    expect(document.querySelector('[data-complete-link-confirm]')).toBeNull()
  })
})
