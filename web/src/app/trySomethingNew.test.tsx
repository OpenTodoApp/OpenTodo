// @vitest-environment happy-dom
// "Try something new" on the Settings home and the phone's list (OpenSpec change
// settings-see-and-try, design D7; settings-navigation "Try something new on the Settings home").
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { offeredTips } from '../lib/tips'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { useCurrentWorkspaceRow } from '../lib/features'
import { resetDeviceId } from '../lib/ops'
import type { WorkspaceEntry } from '../lib/types'
import { workspaceApi } from '../lib/workspaceApi'
import { storeWorkspaces } from '../lib/workspaces'
import { click, render, waitFor } from '../ui/test-utils'
import { TrySomethingNew } from './TrySomethingNew'

const core = { notes: false, habits: false, 'time-tracking': false, focus: false, routines: false, reviews: false, locations: false }
const personal = (extra: Partial<WorkspaceEntry> = {}): WorkspaceEntry =>
  ({ id: 'w-p', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1', features: core, members: [], groups: [], ...extra })
function Loaded() {
  return useCurrentWorkspaceRow() ? <span data-loaded /> : null
}
const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const qa = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)]

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})
afterEach(() => {
  vi.restoreAllMocks()
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
})

describe('try something new', () => {
  it('an owner sees a new feature first, then the workspace features in discovery order, a link to the rest, and the new one is recorded as offered', async () => {
    await storeWorkspaces([personal()])
    const r = await render(<TrySomethingNew />)
    await waitFor(() => q('[data-settings-try-new]') !== null, 'the section')
    // featureDiscovery: People is new; seven workspace features and four of the person's own switches are off (Objectives needs Reviews).
    expect(qa('[data-try-feature]').map((e) => e.dataset.tryFeature)).toEqual(['people', 'notes', 'habits'])
    expect(q('[data-try-feature="notes"]')!.textContent).toContain('Ideas, lists and daily notes')
    expect(q('[data-try-new-all]')!.textContent).toBe('9 more features')
    let tips: string[] = []
    await waitFor(() => { void db.userPrefs.get(USER_PREFS_ID).then((row) => { tips = offeredTips(row) }); return tips.includes('seen:people') }, 'People offered')
    await r.unmount()
  })

  it('Turn on writes the workspace switch and the card says On', async () => {
    await storeWorkspaces([personal()])
    const update = vi.spyOn(workspaceApi, 'update').mockResolvedValue(undefined as never)
    const r = await render(<TrySomethingNew />)
    await waitFor(() => q('[data-try-feature="notes"] button') !== null, 'the notes card')
    await click(q('[data-try-feature="notes"] button')!)
    expect(update).toHaveBeenCalledWith('w-p', { features: { notes: true } })
    await waitFor(() => q('[data-try-feature="notes"] [role="status"]') !== null, 'On')
    await r.unmount()
  })

  it('a member, or anyone offline, sees only their own switches', async () => {
    for (const [ws, online] of [[personal({ role: 'member' }), true], [personal(), false]] as const) {
      await storeWorkspaces([ws])
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online })
      const r = await render(<><Loaded /><TrySomethingNew /></>)
      await waitFor(() => q('[data-try-feature]') !== null, 'the cards')
      expect(qa('[data-try-feature]').map((e) => e.dataset.tryFeature)).toEqual(['people', 'goals', 'sectors'])
      await r.unmount()
    }
  })
})
