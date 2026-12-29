// @vitest-environment happy-dom
// "n more features" (OpenSpec changes start-guide-discovery D6, new-features-come-back;
// first-run "More features in the sidebar") and the habit tip on the completion toast (D3).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { useCurrentWorkspaceRow } from '../lib/features'
import { useUserPrefsRow } from '../lib/localData'
import { completeTask, createTask, mutate, resetDeviceId } from '../lib/ops'
import { offeredTips } from '../lib/tips'
import type { WorkspaceEntry } from '../lib/types'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { storeWorkspaces } from '../lib/workspaces'
import { click, key, render, waitFor } from '../ui/test-utils'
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
  const opened = async () => {
    await waitFor(() => q('[data-more-features-open]') !== null)
    await click(q('[data-more-features-open]')!)
    await waitFor(() => q('[data-testid="more-features"] [data-feature-switch]') !== null)
  }
  const tiles = (group: string) => [...document.querySelectorAll(`[data-more-features-group="${group}"] [data-feature-switch]`)].map((e) => e.getAttribute('data-feature-switch'))
  const tips = async () => offeredTips(await db.userPrefs.get(USER_PREFS_ID))

  it('a new account counts the workspace features and its own: People first under New, then Notes', async () => {
    await storeWorkspaces([personal()])
    const r = await render(<MoreFeaturesButton compact={false} />)
    // 7 workspace features off, and People, Goals, Time sectors, Energy levels, Billing (Objectives waits for Reviews).
    await waitFor(() => q('[data-more-features-open]') !== null)
    expect(q('[data-more-features-open]')!.getAttribute('aria-label')).toBe('12 more features')
    await opened()
    expect(tiles('new')).toEqual(['people'])
    expect(q('[data-feature-switch="people"]')!.hasAttribute('data-feature-new')).toBe(true)
    expect(tiles('workspace')[0]).toBe('notes')
    expect(q('[data-feature-switch="notes"] [data-feature-line]')!.textContent).toBe('Ideas, lists and daily notes')
    expect(tiles('personal')).toEqual(['goals', 'sectors', 'energy', 'billing'])
    expect(q('[data-features-what-else]')).not.toBeNull()
    // Opening records People as offered, so it is not New again.
    await waitFor(async () => (await tips()).includes('seen:people'))
    await r.unmount()
  })

  it('with every workspace feature on, the own switches still count; People turns on from the sheet', async () => {
    await storeWorkspaces([personal({ features: {} })])
    const r = await render(<MoreFeaturesButton compact={false} />)
    await waitFor(() => q('[data-more-features-open]') !== null)
    // People, Goals, Objectives, Time sectors, Energy levels, Billing.
    expect(q('[data-more-features-open]')!.getAttribute('aria-label')).toBe('6 more features')
    await opened()
    await click(q('[data-feature-switch="people"]')!)
    await waitFor(async () => (await db.userPrefs.get(USER_PREFS_ID))?.people === 'on')
    await r.unmount()
  })

  it('leaves when everything is on; a member sees only their own switches', async () => {
    await storeWorkspaces([personal({ features: {} })])
    await mutate('user_prefs', USER_PREFS_ID, { people: 'on', goals: 'on', objectives: 'on', time_sectors: 'on', energy: 'on', billing: 'on' })
    const r = await render(<><Loaded /><MoreFeaturesButton compact={false} /></>)
    await waitFor(() => q('[data-loaded]') !== null, 'the workspace row')
    expect(q('[data-more-features]')).toBeNull()
    await r.unmount()
    await mutate('user_prefs', USER_PREFS_ID, { goals: '' })
    await storeWorkspaces([personal({ role: 'member' })])
    const r2 = await render(<MoreFeaturesButton compact={false} />)
    await waitFor(() => q('[data-more-features-open]') !== null)
    expect(q('[data-more-features-open]')!.getAttribute('aria-label')).toBe('1 more feature')
    await opened()
    expect(tiles('workspace')).toEqual([])
    await r2.unmount()
  })

  it('Hide writes features and the new ones into tips, so no device shows it again', async () => {
    await storeWorkspaces([personal()])
    const r = await render(<MoreFeaturesButton compact={false} />)
    await opened()
    await click(q('[data-more-features-hide]')!)
    await waitFor(() => q('[data-more-features]') === null)
    expect(await tips()).toEqual(['seen:people', 'features'])
    await r.unmount()
  })

  it('after Hide, it comes back once for a new feature only, not for the switches it showed before', async () => {
    await storeWorkspaces([personal()])
    // Hidden before People existed: Goals and the workspace's features stay quiet.
    await mutate('user_prefs', USER_PREFS_ID, { tips: 'features' })
    const r = await render(<MoreFeaturesButton compact={false} />)
    await waitFor(() => q('[data-more-features-open]') !== null)
    expect(q('[data-more-features-open]')!.getAttribute('aria-label')).toBe('1 more feature')
    await opened()
    expect(tiles('new')).toEqual(['people'])
    await waitFor(async () => (await tips()).includes('seen:people'))
    // The sheet stays open while it is read; closed, the button is gone for good.
    expect(q('[data-testid="more-features"]')).not.toBeNull()
    await key(document, 'Escape')
    await waitFor(() => q('[data-testid="more-features"]') === null && q('[data-more-features]') === null)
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
