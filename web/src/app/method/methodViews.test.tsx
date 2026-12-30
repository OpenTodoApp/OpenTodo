// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { act } from 'react'
import { db, useDatabase } from '../../lib/db'
import { createLabel } from '../../lib/labels'
import { createProject, createTask, resetDeviceId, setTaskCompleted, updateTask } from '../../lib/ops'
import { noNextActionUndoable, outOfAnytimeUndoable } from '../../lib/undoActions'
import { click, render, type, waitFor } from '../../ui/test-utils'
import { navigate } from '../router'
import { NextActions, WaitingView } from './MethodListView'

let n = 0
beforeEach(() => {
  useDatabase(`method-views-${Date.now()}-${n++}`)
  resetDeviceId()
  window.history.replaceState(null, '', '/anytime/first')
  // The router keeps the route it last went to: start each test from Anytime's next actions.
  navigate({ view: 'anytime', first: true }, { replace: true })
})

const groups = (root: ParentNode) => [...root.querySelectorAll('[data-group]')].map((g) => ({
  heading: g.querySelector('[data-group-label]')?.textContent,
  titles: [...g.querySelectorAll('[data-task-id]')].map((r) => r.getAttribute('data-task-id')),
}))

describe('Anytime: First task per project (method-views, fewer-destinations D1)', () => {
  it('Complete and continue: the next step of the project takes the place of the completed one', async () => {
    const garage = await createProject({ name: 'Garage' })
    const wall = await createTask({ title: 'Measure wall', project_id: garage })
    const brackets = await createTask({ title: 'Buy brackets', project_id: garage })
    await updateTask(brackets, { blocked_by: [wall] })
    const r = await render(<NextActions />)
    await waitFor(() => groups(r.container).length === 1)
    expect(groups(r.container)).toEqual([{ heading: 'Anywhere', titles: [wall] }])
    await setTaskCompleted(wall, true)
    await waitFor(() => groups(r.container)[0]?.titles[0] === brackets)
    await r.unmount()
  })

  it('Two contexts: a next action is listed under both, Anywhere last', async () => {
    const calls = await createLabel({ name: '@calls' })
    const errands = await createLabel({ name: '@errands' })
    const urgent = await createLabel({ name: 'urgent' })
    const home = await createProject({ name: 'Home' })
    const work = await createProject({ name: 'Work' })
    const plumber = await createTask({ title: 'Call the plumber', project_id: home, labels: [calls, errands, urgent] })
    const report = await createTask({ title: 'Write the report', project_id: work })
    const r = await render(<NextActions />)
    await waitFor(() => groups(r.container).length === 3)
    expect(groups(r.container)).toEqual([
      { heading: '@calls', titles: [plumber] }, { heading: '@errands', titles: [plumber] }, { heading: 'Anywhere', titles: [report] },
    ])
    await r.unmount()
  })

  it('What the list holds: the projects without one as one link that lists them, each with its next-step field', async () => {
    await createProject({ name: 'Home' }).then((home) => createTask({ title: 'Call the plumber', project_id: home }))
    const garden = await createProject({ name: 'Garden' })
    const r = await render(<NextActions />)
    await waitFor(() => !!r.container.querySelector('[data-method-summary]'))
    expect(r.container.querySelector('[data-method-summary]')!.textContent).toBe('1 project without a next action')
    expect(r.container.querySelector('[data-group] [data-group-count]')!.textContent).toContain('1')
    // Anytime's header (no icon) and its quick add, in both modes.
    expect(r.container.querySelector('[data-page-title] svg')).toBeNull()
    expect(r.container.querySelector('input[aria-label="Add a task"], textarea[aria-label="Add a task"], [role="combobox"][aria-label="Add a task"]')).not.toBeNull()
    expect(r.container.querySelector('[data-next-without-group]')).toBeNull()
    await click(r.container.querySelector<HTMLButtonElement>('[data-next-without]')!)
    await waitFor(() => !!r.container.querySelector(`[data-next-without-group] [data-next-project="${garden}"]`))
    expect(r.container.querySelector('[data-next-without]')).toBeNull()
    // The first project's field opens and takes the focus; Enter adds its next step.
    await waitFor(() => document.activeElement?.matches(`[data-loop-add-next="${garden}"]`) ?? false)
    await type(document.activeElement as HTMLInputElement, 'Buy seeds')
    await act(async () => { (document.activeElement as HTMLInputElement).form!.requestSubmit() })
    await waitFor(() => !r.container.querySelector(`[data-next-project="${garden}"]`))
    expect((await db.tasks.toArray()).some((x) => x.title === 'Buy seeds' && x.project_id === garden)).toBe(true)
    await r.unmount()
  })

  it('Empty: no project yet opens Projects; projects without one say Nothing to do next', async () => {
    const r = await render(<NextActions />)
    await waitFor(() => r.container.textContent?.includes('No projects yet.') ?? false)
    await click([...r.container.querySelectorAll('button')].find((b) => b.textContent === 'Open Projects')!)
    expect(window.location.pathname).toBe('/projects')
    await r.unmount()
    await createProject({ name: 'Garden' })
    const r2 = await render(<NextActions />)
    await waitFor(() => r2.container.textContent?.includes('Nothing to do next.') ?? false)
    await r2.unmount()
  })

  it('A project kept out of Anytime has no row: neither its next action nor itself (keep-project-out-of-anytime)', async () => {
    const shop = await createProject({ name: 'Shopping' })
    await createTask({ title: 'Milk', project_id: shop })
    await createProject({ name: 'Bakery', parent_id: shop })
    const home = await createProject({ name: 'Home' })
    const shelf = await createTask({ title: 'Fix the shelf', project_id: home })
    const r = await render(<NextActions />)
    await waitFor(() => !!r.container.querySelector('[data-method-summary]') && groups(r.container)[0]?.titles.length === 2)
    await act(async () => { await outOfAnytimeUndoable(shop, true, 'Anytime leaves out Shopping') })
    await waitFor(() => groups(r.container)[0]?.titles.length === 1)
    expect(groups(r.container)).toEqual([{ heading: 'Anywhere', titles: [shelf] }])
    expect(r.container.querySelector('[data-method-summary]')).toBeNull()
    await r.unmount()
  })

  it('Empty with every project settled: Nothing to do next, and the project walk', async () => {
    await noNextActionUndoable(await createProject({ name: 'Garden' }), true, 'Garden doesn’t need a next action')
    const r = await render(<NextActions />)
    await waitFor(() => r.container.textContent?.includes('Nothing to do next.') ?? false)
    await click([...r.container.querySelectorAll('button')].find((b) => b.textContent === 'Walk your projects')!)
    expect(window.location.pathname).toBe('/review/projects')
    await r.unmount()
  })
})

describe('Waiting view (method-views)', () => {
  it('Delegated: a task assigned to Ana is under her; a blocked task names its blocker; Blocker done', async () => {
    const home = await createProject({ name: 'Household' })
    const tap = await createTask({ title: 'Fix the tap', project_id: home })
    await updateTask(tap, { assignee_id: 'ana' })
    const parts = await createTask({ title: 'Order the parts', project_id: home })
    const fit = await createTask({ title: 'Fit the shelf', project_id: home })
    await updateTask(fit, { blocked_by: [parts] })
    const r = await render(<WaitingView />)
    await waitFor(() => groups(r.container).length === 2)
    expect(groups(r.container)).toEqual([{ heading: 'Someone else', titles: [tap] }, { heading: 'Blocked by another task', titles: [fit] }])
    expect(r.container.textContent).toContain('Waits for Order the parts')
    await setTaskCompleted(parts, true)
    await waitFor(() => groups(r.container).length === 1)
    await r.unmount()
  })
})
