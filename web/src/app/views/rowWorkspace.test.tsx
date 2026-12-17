// @vitest-environment happy-dom
// Workspace on rows (OpenSpec change row-workspace-chip): a saved view's Show on rows
// offers Workspace with several workspaces, off by default; turned on, each row shows
// its task's workspace and the view stores `+workspace`.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createTask, resetDeviceId } from '../../lib/ops'
import { createView } from '../../lib/views'
import { switchTo } from '../../lib/workspaces'
import type { Workspace } from '../../lib/types'
import { click, render, waitFor } from '../../ui/test-utils'
import { SavedViewRoute } from '../SavedViewView'

let n = 0
beforeEach(() => {
  useDatabase(`row-workspace-${Date.now()}-${n++}`)
  resetDeviceId()
  localStorage.clear()
  history.replaceState(null, '', '/')
})

const ws = (id: string, name: string, def: boolean): Workspace => ({ id, name, icon: '', color: '', default: def, role: 'owner', ownerId: 'u1' })
const panel = () => document.querySelector('[data-display-panel]') as HTMLElement | null
const chips = (root: ParentNode) => [...root.querySelectorAll('[data-task-id] [data-row-workspace]')].map((x) => x.textContent?.trim())

describe('Workspace on rows', () => {
  it('is off by default, and turned on shows each task\'s workspace on a view across workspaces', async () => {
    await db.workspaces.bulkPut([ws('w-home', 'Home', true), ws('w-work', 'Work', false)])
    await switchTo('w-home')
    await createTask({ title: 'Water the plants', priority: 1 })
    await switchTo('w-work')
    await createTask({ title: 'Send the invoice', priority: 1 })
    const id = await createView({ name: 'Urgent', query: '(workspace: Home | workspace: Work) & p1', group_by: 'none' })
    const r = await render(<SavedViewRoute id={id} />)
    await waitFor(() => r.container.querySelectorAll('[data-task-id]').length === 2, 'both matches')
    expect(chips(r.container)).toEqual([])

    await click(r.container.querySelector('[data-display-trigger]') as HTMLButtonElement)
    await waitFor(() => !!panel()?.querySelector('[data-prop="workspace"]'), 'the Workspace toggle')
    const toggle = panel()!.querySelector('[data-prop="workspace"]') as HTMLButtonElement
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    await click(toggle)
    await waitFor(async () => (await db.views.get(id))?.hidden_props?.join() === '+workspace', 'the stored choice')
    await waitFor(() => chips(r.container).sort().join() === 'Home,Work', 'the workspace on each row')

    await click(panel()!.querySelector('[data-prop="workspace"]') as HTMLButtonElement)
    await waitFor(() => chips(r.container).length === 0, 'the chips gone')
    expect((await db.views.get(id))?.hidden_props).toEqual([])
    await r.unmount()
  })

  it('is not offered with one workspace', async () => {
    await createTask({ title: 'Water the plants', priority: 1 })
    const id = await createView({ name: 'Urgent', query: 'p1', group_by: 'none' })
    const r = await render(<SavedViewRoute id={id} />)
    await waitFor(() => r.container.querySelectorAll('[data-task-id]').length === 1, 'the match')
    await click(r.container.querySelector('[data-display-trigger]') as HTMLButtonElement)
    await waitFor(() => !!panel()?.querySelector('[data-prop="date"]'), 'the panel')
    expect(panel()!.querySelector('[data-prop="workspace"]')).toBeNull()
    await r.unmount()
  })
})
