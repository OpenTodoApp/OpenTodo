// @vitest-environment happy-dom
// The Sharing switch (OpenSpec change sharing-switch, GitHub issue 3743): off hides every
// way to start sharing, and what is shared, public or invited already keeps its controls.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import type { FeatureId } from '../lib/features'
import { createProject, createTask } from '../lib/ops'
import { featureChanges, featuresOn } from '../lib/setupPresets'
import { moreFeatures } from '../lib/featureDiscovery'
import type { Project, User, WorkspaceEntry } from '../lib/types'
import { storeWorkspaces } from '../lib/workspaces'
import { click, flush, key, mockFetch, render, waitFor } from '../ui/test-utils'
import type { ListState } from './listActions'
import { commands, type PaletteContext } from './palette/registry'
import { ProjectHeader } from './ProjectHeader'
import { ProjectRowMenu } from './ProjectRowMenu'
import { TriageView } from './TriageView'
import { ViewsView } from './ViewsPage'
import { ME, membership, open, setupTaskDetailTests } from './task-detail/taskDetail.testkit'

setupTaskDetailTests()

const workspace = (features: Partial<Record<FeatureId, boolean>>): WorkspaceEntry =>
  ({ id: 'w-p', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: ME, features, members: [], groups: [] })
const sharing = (on: boolean) => storeWorkspaces([workspace(on ? {} : { sharing: false })])

/** What the server knows of the project: its public links and its waiting invite links. */
function server({ links = 0, invites = 0 } = {}) {
  const asked: string[] = []
  mockFetch((_method, path) => {
    asked.push(path)
    if (path.endsWith('/public-links')) return { links: Array.from({ length: links }, (_, i) => ({ id: `l${i}` })) }
    if (path.endsWith('/invites')) return { invites: Array.from({ length: invites }, (_, i) => ({ id: `i${i}` })) }
    return {}
  })
  return asked
}
beforeEach(() => { server() })
afterEach(() => { vi.unstubAllGlobals() })

const project = async (name: string) => (await db.projects.get(await createProject({ name })))!
const share = (root: Element) => root.querySelector('[data-project-share]')
const dialog = () => document.querySelector('[role="dialog"]')

async function header(p: Project) {
  const r = await render(<ProjectHeader project={p} userId={ME} />)
  await waitFor(() => !!r.container.querySelector('[data-project-name]'), 'the header')
  await flush(); await flush()
  return r
}

describe('Share on a project', () => {
  it('is offered with Sharing on, without asking for the invite links', async () => {
    await sharing(true)
    const asked = server()
    const r = await header(await project('Home'))
    await waitFor(() => !!share(r.container))
    expect(asked.some((u) => u.endsWith('/invites'))).toBe(false)
    await r.unmount()
  })

  it('is gone with Sharing off, and Shift+S does nothing', async () => {
    await sharing(false)
    const r = await header(await project('Home'))
    await waitFor(() => !share(r.container), 'no Share')
    await key(document.body, 'S', { shiftKey: true })
    await flush()
    expect(dialog()).toBeNull()
    await r.unmount()
  })

  it('stays with Sharing off where someone else is in the project', async () => {
    await sharing(false)
    const p = await project('Team')
    await membership(p.id, ME, 'u-bob')
    const r = await header(p)
    await waitFor(() => !!share(r.container))
    await r.unmount()
  })

  it('stays with Sharing off while a public link is active, and says Public', async () => {
    await sharing(false)
    server({ links: 1 })
    const r = await header(await project('Home'))
    await waitFor(() => share(r.container)?.textContent?.includes('Public') === true)
    await r.unmount()
  })

  it('stays with Sharing off while an invite link waits', async () => {
    await sharing(false)
    server({ invites: 1 })
    const r = await header(await project('Home'))
    await waitFor(() => !!share(r.container))
    await r.unmount()
  })

  it('leaves the sidebar row\'s menu, but not where the project is shared', async () => {
    await sharing(false)
    const alone = await project('Alone'), team = await project('Team')
    await membership(team.id, ME, 'u-bob')
    for (const [p, offered] of [[alone, false], [team, true]] as const) {
      const r = await render(<ProjectRowMenu project={p} appearance />)
      await flush()
      await click(r.container.querySelector('button')!)
      await waitFor(() => !!document.querySelector('[data-menu-label="Rename"], [data-menu-label="Rename…"], [data-menu-label="Activity"]'), 'the menu')
      const labels = [...document.querySelectorAll('[data-menu-label]')].map((e) => e.getAttribute('data-menu-label')!)
      expect(labels.some((l) => l === 'Share project…'), p.name).toBe(offered)
      await r.unmount()
    }
  })
})

describe('a task', () => {
  const items = async (v: Awaited<ReturnType<typeof open>>) => (await v.addItems()).map((i) => i.textContent ?? '')
  const actions = async (v: Awaited<ReturnType<typeof open>>) => {
    await click(v.container.querySelector('button[aria-label="Task actions"]')!)
    await waitFor(() => document.querySelectorAll('[role="menuitem"]').length > 0, 'the task menu')
    return document.querySelector('[data-publish-page]')
  }

  it('of your own offers no assignment and no page, only who it waits on', async () => {
    await sharing(false)
    const v = await open(await createTask({ title: 'Read a book' }))
    const labels = await items(v)
    expect(labels.some((l) => l.includes('Show in Assigned to me'))).toBe(false)
    expect(labels.some((l) => l.includes('Waiting on someone'))).toBe(true)
    await key(document.activeElement ?? document.body, 'Escape')
    await v.add('Waiting on someone')
    await waitFor(() => !!v.editor()?.querySelector('[data-waiting-on]'), 'the editor')
    expect(v.editor()!.textContent).not.toContain('Assigned to me')
    await key(v.editor()!, 'Escape')
    expect(await actions(v)).toBeNull()
    await v.unmount()
  })

  it('assigned already still shows it, and can be cleared', async () => {
    await sharing(false)
    const id = await createTask({ title: 'Read a book' })
    await db.tasks.update(id, { assignee_id: ME })
    const v = await open(id)
    await waitFor(() => !!v.row('assignee'))
    await click(v.valueButton('assignee'))
    await waitFor(() => !!v.editor()?.querySelector('[data-facet-clear]'))
    expect(v.editor()!.textContent).toContain('Show in Assigned to me')
    await v.unmount()
  })

  it('in a project with other people is assigned and published as before', async () => {
    await sharing(false)
    const team = await createProject({ name: 'Team' })
    await membership(team, ME, 'u-bob')
    const v = await open(await createTask({ title: 'Order parts', project_id: team }))
    await waitFor(() => !!v.row('assignee'))
    expect(await actions(v)).not.toBeNull()
    await v.unmount()
  })
})

describe('Assigned to me', () => {
  const views = async () => {
    const r = await render(<ViewsView />)
    await waitFor(() => !!r.container.querySelector('[data-builtin-view="someday"]'), 'the built-in views')
    await flush()
    return r
  }

  it('leaves Views with Sharing off, but not while a project has other people', async () => {
    await sharing(false)
    const p = await createProject({ name: 'Once shared' })
    await membership(p, ME)
    const r = await views()
    expect(r.container.querySelector('[data-builtin-view="assigned"]')).toBeNull()
    await r.unmount()
    await membership(p, ME, 'u-bob')
    const r2 = await views()
    await waitFor(() => !!r2.container.querySelector('[data-builtin-view="assigned"]'))
    await r2.unmount()
  })

  it('and Assign leave the palette, but Assign stays on a task of a shared project', () => {
    const task = (project_id: string | null) => ({ id: 't1', title: 'Post', project_id, priority: 4, labels: [], completed_at: null, deleted_at: null })
    const ids = (project_id: string | null, anywhere: boolean) => commands({
      route: { view: 'today' }, user: { id: ME } as User, today: '2026-10-14', task: task(project_id), filterQuery: null, query: '', vimEnabled: false,
      showShortcuts: () => {}, focusQuickAdd: () => false,
      list: { rows: () => [task(project_id)], columns: () => null, selected: () => 't1', select: () => {}, openId: () => null, open: () => {}, openAssignee: () => {},
        readOnly: () => false, manual: () => false, focusQuickAdd: () => false, toggleComplete: async () => {} } as unknown as ListState,
      sharing: { anywhere, inProject: (id: string | null | undefined) => id === 'team' },
    } as unknown as PaletteContext).map((c) => c.id)
    expect(ids(null, false)).not.toContain('go:assigned')
    expect(ids(null, false)).not.toContain('task:assign')
    expect(ids('team', true)).toEqual(expect.arrayContaining(['go:assigned', 'task:assign']))
  })
})

describe('Process the Inbox', () => {
  it('offers Delegate only where it can be used, or while Sharing is on', async () => {
    await createTask({ title: 'Call the bank' })
    for (const on of [true, false]) {
      await sharing(on)
      const r = await render(<TriageView />)
      await waitFor(() => r.container.textContent!.includes('Skip'), 'the decisions')
      await flush()
      expect(r.container.textContent!.includes('Delegate'), String(on)).toBe(on)
      expect(r.container.textContent!.includes('Delegating needs'), String(on)).toBe(on)
      await r.unmount()
    }
  })
})

describe('the setup and the discovery button', () => {
  it('leave Sharing as it is: on from the start, never switched off by a start, never counted', () => {
    expect(featuresOn({ features: {} })).toContain('sharing')
    expect(featureChanges({ features: {} }, ['calendar'])).not.toHaveProperty('sharing')
    expect(featureChanges({ features: { sharing: false } }, [])).not.toHaveProperty('sharing')
    expect(moreFeatures({ features: { sharing: false } }, true, null, []).workspace).toEqual([])
  })
})
