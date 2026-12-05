// @vitest-environment happy-dom
// Show on rows on list pages (GitHub issue #2263): a project, a label, Today, Upcoming
// and the Inbox choose which properties their rows show, as a saved view does, one
// synced list per page.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { listDisplayOf, setListDisplay } from '../lib/listDisplay'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'

let n = 0
beforeEach(() => {
  mockFetch(noPublicLinks)
  useDatabase(`list-row-fields-${Date.now()}-${n++}`)
  resetDeviceId()
  localStorage.clear()
})
afterEach(() => { vi.unstubAllGlobals() })

const rowText = (root: ParentNode) => root.querySelector('[data-task-id]')?.textContent ?? ''
const panel = () => document.querySelector('[data-display-panel]')

describe('Show on rows on list pages', () => {
  it('reads unknown properties as shown and keeps known ones in order', () => {
    expect(listDisplayOf('project', { hidden_props: ['labels', 'sparkle', 'estimate'] }).hidden).toEqual(['labels', 'estimate'])
    expect(listDisplayOf('inbox', { inbox_hidden_props: 'estimate' }).hidden).toEqual([])
  })

  it('the Inbox panel hides the estimate from its rows and stores it for the account', async () => {
    await createTask({ title: 'Call the bank', estimate_minutes: 30 })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => rowText(r.container).includes('30m'), 'the estimate on the row')
    await click(r.container.querySelector('[data-display-trigger]') as HTMLButtonElement)
    await waitFor(() => !!panel()?.querySelector('[data-prop="estimate"]'), 'Show on rows in the panel')
    await click(panel()!.querySelector('[data-prop="estimate"]') as HTMLButtonElement)
    await waitFor(async () => ((await db.userPrefs.get('me')) as { inbox_hidden_props?: string[] } | undefined)?.inbox_hidden_props?.join() === 'estimate', 'the stored choice')
    await waitFor(() => !rowText(r.container).includes('30m'), 'the row without its estimate')
    await r.unmount()
  })

  it('a project keeps its own choice', async () => {
    const p = await createProject({ name: 'Garden' })
    await createTask({ title: 'Prune the roses', project_id: p, estimate_minutes: 45 })
    await setListDisplay({ kind: 'project', id: p }, { hidden: ['estimate'] })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => rowText(r.container).includes('Prune the roses'), 'the row')
    expect(rowText(r.container)).not.toContain('45m')
    expect(listDisplayOf('project', await db.prefs.get(p)).hidden).toEqual(['estimate'])
    await r.unmount()
  })
})
