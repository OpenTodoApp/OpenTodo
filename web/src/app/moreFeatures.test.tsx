// @vitest-environment happy-dom
// "n more features" (OpenSpec change start-guide-discovery D6, first-run "More features
// in the sidebar") and the habit tip on the completion toast (D3).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { useCurrentWorkspaceRow } from '../lib/features'
import { useUserPrefsRow } from '../lib/localData'
import { completeTask, createTask, resetDeviceId } from '../lib/ops'
import { offeredTips } from '../lib/tips'
import type { WorkspaceEntry } from '../lib/types'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { storeWorkspaces } from '../lib/workspaces'
import { click, render, waitFor } from '../ui/test-utils'
import { bulkToast, hideBulkToast } from './bulk/toastStore'
import { MoreFeaturesButton } from './MoreFeaturesEntry'
import { completeWithUndo } from './undoable'

const core = { notes: false, habits: false, 'time-tracking': false, focus: false, routines: false, reviews: false, locations: false }
const personal = (extra: Partial<WorkspaceEntry> = {}): WorkspaceEntry =>
  ({ id: 'w-p', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1', features: core, members: [], groups: [], ...extra })
/** Marks the moment the workspace row and the preferences have loaded, so an absent row means absent. */
function Loaded() {
  const ws = useCurrentWorkspaceRow()
  const row = useUserPrefsRow()
  return ws && row !== undefined ? <span data-loaded /> : null
}
const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  hideBulkToast()
})
afterEach(() => { vi.restoreAllMocks() })

describe('more features in the sidebar', () => {
  it('a new account sees "7 more features"; it opens the described tiles, Notes first', async () => {
    await storeWorkspaces([personal()])
    const r = await render(<MoreFeaturesButton compact={false} />)
    await waitFor(() => q('[data-more-features-open]') !== null)
    expect(q('[data-more-features-open]')!.getAttribute('aria-label')).toBe('7 more features')
    await click(q('[data-more-features-open]')!)
    await waitFor(() => q('[data-testid="more-features"] [data-feature-switch]') !== null)
    expect(q('[data-testid="more-features"] [data-feature-switch]')!.getAttribute('data-feature-switch')).toBe('notes')
    expect(q('[data-feature-switch="notes"] [data-feature-line]')!.textContent).toBe('Ideas, lists and daily notes')
    expect(q('[data-features-what-else]')).not.toBeNull()
    await r.unmount()
  })

  it('leaves when everything is on, and is never shown to a member', async () => {
    await storeWorkspaces([personal({ features: {} })])
    const r = await render(<><Loaded /><MoreFeaturesButton compact={false} /></>)
    await waitFor(() => q('[data-loaded]') !== null, 'the workspace row')
    expect(q('[data-more-features]')).toBeNull()
    await r.unmount()
    await storeWorkspaces([personal({ role: 'member' })])
    const r2 = await render(<><Loaded /><MoreFeaturesButton compact={false} /></>)
    await waitFor(() => q('[data-loaded]') !== null, 'the workspace row')
    expect(q('[data-more-features]')).toBeNull()
    await r2.unmount()
  })

  it('Hide writes features into tips, so no device shows it again', async () => {
    await storeWorkspaces([personal()])
    const r = await render(<MoreFeaturesButton compact={false} />)
    await waitFor(() => q('[data-more-features-open]') !== null)
    await click(q('[data-more-features-open]')!)
    await waitFor(() => q('[data-more-features-hide]') !== null)
    await click(q('[data-more-features-hide]')!)
    await waitFor(() => q('[data-more-features]') === null)
    expect(offeredTips(await db.userPrefs.get(USER_PREFS_ID))).toEqual(['features'])
    await r.unmount()
  })
})

describe('the habit tip on the completion toast', () => {
  it('the third run offers Track as a habit beside Undo; it marks the habit and turns Habits on; once', async () => {
    const run = await createTask({ title: 'Run', due: { date: '2026-12-01' }, recurrence: 'every day' })
    await completeTask(run, { today: '2026-12-01' })
    await completeTask(run, { today: '2026-12-02' })
    await completeWithUndo(run, true)
    const toast = bulkToast()!
    // The toast names the next date (start-view-key-next-date D3).
    expect(toast.label).toMatch(/^“Run” completed\. Next: /)
    expect(toast.undoId).not.toBeNull()
    expect(toast.action?.label).toBe('Track as a habit')
    toast.action!.run()
    await waitFor(async () => (await db.tasks.get(run))?.habit === true)
    expect((await db.userPrefs.get(USER_PREFS_ID))?.habits).toBe('on')
    expect(offeredTips(await db.userPrefs.get(USER_PREFS_ID))).toEqual(['habit'])
    // Offered once: the next daily task's third run shows Undo only.
    const read = await createTask({ title: 'Read', due: { date: '2026-12-01' }, recurrence: 'every day' })
    await completeTask(read, { today: '2026-12-01' })
    await completeTask(read, { today: '2026-12-02' })
    await completeWithUndo(read, true)
    expect(bulkToast()!.action).toBeUndefined()
  })
})
