// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { useDatabase } from '../../lib/db'
import { createLabel } from '../../lib/labels'
import { createProject, createTask, resetDeviceId, setTaskCompleted, updateTask } from '../../lib/ops'
import { noNextActionUndoable } from '../../lib/undoActions'
import { click, render, waitFor } from '../../ui/test-utils'
import { navigate } from '../router'
import { NextView, WaitingView } from './MethodListView'

let n = 0
beforeEach(() => {
  useDatabase(`method-views-${Date.now()}-${n++}`)
  resetDeviceId()
  window.history.replaceState(null, '', '/next')
  // The router keeps the route it last went to: start each test from Next.
  navigate({ view: 'next' }, { replace: true })
})

const groups = (root: ParentNode) => [...root.querySelectorAll('[data-group]')].map((g) => ({
  heading: g.querySelector('[data-group-label]')?.textContent,
  titles: [...g.querySelectorAll('[data-task-id]')].map((r) => r.getAttribute('data-task-id')),
}))

describe('Next view (method-views)', () => {
  it('Complete and continue: the next step of the project takes the place of the completed one', async () => {
    const garage = await createProject({ name: 'Garage' })
    const wall = await createTask({ title: 'Measure wall', project_id: garage })
    const brackets = await createTask({ title: 'Buy brackets', project_id: garage })
    await updateTask(brackets, { blocked_by: [wall] })
    const r = await render(<NextView />)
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
    const r = await render(<NextView />)
    await waitFor(() => groups(r.container).length === 3)
    expect(groups(r.container)).toEqual([
      { heading: '@calls', titles: [plumber] }, { heading: '@errands', titles: [plumber] }, { heading: 'Anywhere', titles: [report] },
    ])
    await r.unmount()
  })

  it('What the list holds: the count and the projects without one above the list, a count on each bar, none beside the title', async () => {
    const home = await createProject({ name: 'Home' })
    const garden = await createProject({ name: 'Garden' })
    await createTask({ title: 'Call the plumber', project_id: home })
    const r = await render(<NextView />)
    await waitFor(() => !!r.container.querySelector('[data-method-summary]'))
    expect(r.container.querySelector('[data-method-summary]')!.textContent).toBe('1 next action · 1 project without one')
    expect(r.container.querySelector('[data-group] [data-group-count]')!.textContent).toContain('1')
    expect(r.container.querySelector('h1')?.parentElement?.textContent ?? '').not.toMatch(/\d/)
    // The projects without one follow the list, each with its field; the summary's link moves there.
    expect(r.container.querySelector(`[data-next-project="${garden}"] [data-loop-facts]`)?.textContent).toBe('Empty')
    // A quiet "Add next step" until asked; the summary's link opens the first one's field.
    expect(r.container.querySelector(`[data-next-project="${garden}"] [data-loop-add-next]`)).toBeNull()
    // Its name starts with its visible text (WCAG 2.5.3 label in name).
    expect(r.container.querySelector(`[data-next-project="${garden}"] [data-add-next-open]`)?.getAttribute('aria-label')).toBe('Add next step for Garden')
    await click(r.container.querySelector<HTMLAnchorElement>('[data-next-without]')!)
    await waitFor(() => document.activeElement === r.container.querySelector(`[data-next-project="${garden}"] [data-loop-add-next]`), 'the open field')
    await r.unmount()
  })

  it('Empty: says why and offers the step that fills it; projects without one are listed instead', async () => {
    const r = await render(<NextView />)
    await waitFor(() => r.container.textContent?.includes('No projects yet.') ?? false)
    await click([...r.container.querySelectorAll('button')].find((b) => b.textContent === 'Open Projects')!)
    expect(window.location.pathname).toBe('/projects')
    await r.unmount()
    navigate({ view: 'next' }, { replace: true })
    await createProject({ name: 'Garden' })
    await createProject({ name: 'Garage' })
    const r2 = await render(<NextView />)
    await waitFor(() => r2.container.querySelectorAll('[data-next-project]').length === 2)
    expect(r2.container.querySelector('[data-method-summary]')!.textContent).toBe('0 next actions · 2 projects without one')
    expect(r2.container.querySelector('[data-empty-view]')).toBeNull()
    await r2.unmount()
  })

  it('Empty with every project settled: Nothing to do next, and the project walk', async () => {
    await noNextActionUndoable(await createProject({ name: 'Garden' }), true, 'Garden doesn’t need a next action')
    const r = await render(<NextView />)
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
