// @vitest-environment happy-dom
// The task as a page (OpenSpec change task-full-page): a task opens at /task/<id>
// with the breadcrumb and its place in the list, j and k step through that list,
// Esc returns to it with the task selected, and a reload or a link renders the page.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setTaskOpen } from '../lib/userPrefs'
import { db } from '../lib/db'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { createView } from '../lib/views'
import { todayISO } from '../lib/dates'
import type { User } from '../lib/types'
import { click, key, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'
import { TaskDetail } from './task-detail/TaskDetail'
import { resetTaskTrail } from './taskTrail'


const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  resetTaskTrail()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => { vi.unstubAllGlobals(); resetPanel(); resetTaskTrail() })

const page = () => document.querySelector<HTMLElement>('[data-detail-variant="page"]')
const rowOpen = (title: string) => [...document.querySelectorAll<HTMLElement>('[data-task-id] button.min-w-0')].find((b) => b.textContent?.includes(title))!
const title = () => page()?.querySelector<HTMLTextAreaElement>('[aria-label="Title"]')?.value
const position = () => document.querySelector('[data-task-position] [aria-hidden]')?.textContent

async function projectOfThree() {
  const project = await createProject({ name: 'Home' })
  const ids = [
    await createTask({ title: 'Paint the fence', project_id: project, priority: 2 }),
    await createTask({ title: 'Fix the gate', project_id: project }),
    await createTask({ title: 'Clean the gutters', project_id: project }),
  ]
  return { project, ids }
}

describe('the task page', () => {
  it('opens from a list as a page: breadcrumb, the title, and the checkbox completes the task', async () => {
    const { project, ids } = await projectOfThree()
    navigate({ view: 'project', id: project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Paint the fence'))
    await click(rowOpen('Paint the fence'))
    await waitFor(() => location.pathname === `/task/${ids[0]}` && !!page())
    // Nothing docks beside a list: no panel, no list behind the page.
    expect(document.querySelector('[data-detail-variant="panel"]')).toBeNull()
    expect(document.querySelector('[data-task-id]')).toBeNull()
    const crumbs = page()!.querySelector('[data-breadcrumb]')!
    expect(crumbs.querySelector('[data-crumb="project"]')!.textContent).toContain('Home')
    expect(crumbs.querySelector('[data-crumb="task"]')!.textContent).toBe('Paint the fence')
    expect(page()!.querySelector<HTMLTextAreaElement>('[aria-label="Title"]')!.value).toBe('Paint the fence')
    await click(page()!.querySelector<HTMLButtonElement>('[data-panel-complete]')!)
    await waitFor(() => !!document.querySelector('[data-panel-complete][aria-pressed="true"]'))
    expect((await db.tasks.get(ids[0]))!.completed_at).not.toBeNull()
    await r.unmount()
  })

  it('shows its place in the list, steps with j and k, and Esc returns to the list with the task selected', async () => {
    const { project, ids } = await projectOfThree()
    navigate({ view: 'project', id: project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Fix the gate'))
    await click(rowOpen('Fix the gate'))
    await waitFor(() => location.pathname === `/task/${ids[1]}` && !!page())
    expect(position()).toBe('2 / 3')
    await key(document.body, 'j')
    await waitFor(() => location.pathname === `/task/${ids[2]}` && position() === '3 / 3')
    expect(document.querySelector<HTMLButtonElement>('[data-task-next]')!.disabled).toBe(true)
    // Previous before Next, in reading order as on screen.
    const prev = document.querySelector('[data-task-prev]')!
    expect(prev.compareDocumentPosition(document.querySelector('[data-task-next]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // At the end of the list j does nothing.
    await key(document.body, 'j')
    expect(location.pathname).toBe(`/task/${ids[2]}`)
    await key(document.body, 'k')
    await waitFor(() => location.pathname === `/task/${ids[1]}` && position() === '2 / 3')
    await key(document.body, 'Escape')
    await waitFor(() => location.pathname === `/project/${project}` && !page())
    await waitFor(() => document.querySelector('[data-task-id][aria-current]')?.getAttribute('data-task-id') === ids[1])
    await r.unmount()
  })

  it('Esc goes back to the list after an overlay on the page left a released marker entry above it', async () => {
    const { project, ids } = await projectOfThree()
    navigate({ view: 'project', id: project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Fix the gate'))
    await click(rowOpen('Fix the gate'))
    await waitFor(() => location.pathname === `/task/${ids[1]}` && !!page())
    // An overlay opened and closed on the page (useBackToClose): its marker stays behind as a forward entry.
    history.pushState({ overlay: 1 }, '')
    await act(async () => history.back())
    await waitFor(() => (history.state as { overlay?: number } | null)?.overlay === undefined, 'back on the page entry')
    await key(document.body, 'Escape')
    await waitFor(() => location.pathname === `/project/${project}` && !page())
    // Esc went back to the list's own entry rather than pushing a new one: Back leaves the list, not to the task.
    await act(async () => history.back())
    await waitFor(() => location.pathname === '/', 'Back goes to the page before the list')
    await r.unmount()
  })

  it('a reload of /task/<id> renders the page; Close goes to the task’s own list with it selected', async () => {
    const id = await createTask({ title: 'Call the bank' })
    navigate({ view: 'task', id })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!page())
    expect(document.querySelector<HTMLTextAreaElement>('[aria-label="Title"]')!.value).toBe('Call the bank')
    // Opened from the address: no list to count in.
    expect(document.querySelector('[data-task-position]')).toBeNull()
    await click(document.querySelector<HTMLButtonElement>('[data-task-close]')!)
    await waitFor(() => location.pathname === '/' && !page())
    await waitFor(() => document.querySelector('[data-task-id][aria-current]')?.getAttribute('data-task-id') === id)
    await r.unmount()
  })

  it('the first crumb names the list the task was opened from and leads back to it', async () => {
    const project = await createProject({ name: 'Home' })
    const id = await createTask({ title: 'Water the plants', project_id: project, due: { date: todayISO() } })
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Water the plants'))
    const from = location.pathname
    await click(rowOpen('Water the plants'))
    await waitFor(() => location.pathname === `/task/${id}` && !!page())
    const crumbs = page()!.querySelector('[data-breadcrumb]')!
    const origin = crumbs.querySelector<HTMLButtonElement>('button[data-crumb="origin"]')!
    expect(origin.textContent).toBe('Today')
    expect(crumbs.querySelector('[data-crumb="project"]')!.textContent).toContain('Home')
    await click(origin)
    await waitFor(() => location.pathname === from && !page())
    await waitFor(() => document.querySelector('[data-task-id][aria-current]')?.getAttribute('data-task-id') === id)
    await r.unmount()
  })

  it('a task opened from a saved view names it with a space after "Views"', async () => {
    await createTask({ title: 'Call the bank', priority: 1 })
    const view = await createView({ name: 'Calls', query: 'p1' })
    navigate({ view: 'view', id: view })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Call the bank'))
    await click(rowOpen('Call the bank'))
    await waitFor(() => !!page())
    expect(page()!.querySelector('[data-crumb="origin"]')!.textContent).toBe('Views Calls')
    await r.unmount()
  })

  it('opened from its own project, the project is the first crumb and leads back', async () => {
    const { project, ids } = await projectOfThree()
    navigate({ view: 'project', id: project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Fix the gate'))
    await click(rowOpen('Fix the gate'))
    await waitFor(() => location.pathname === `/task/${ids[1]}` && !!page())
    const crumbs = page()!.querySelector('[data-breadcrumb]')!
    expect(crumbs.querySelector('[data-crumb="origin"]')).toBeNull()
    await click(crumbs.querySelector<HTMLButtonElement>('button[data-crumb="project"]')!)
    await waitFor(() => location.pathname === `/project/${project}` && !page())
    await waitFor(() => document.querySelector('[data-task-id][aria-current]')?.getAttribute('data-task-id') === ids[1])
    await r.unmount()
  })

  it('without a trail, a task without a project offers Inbox as a link', async () => {
    const id = await createTask({ title: 'Loose end' })
    history.replaceState(null, '', `/task/${id}`)
    navigate({ view: 'task', id }, { replace: true })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!page())
    const inbox = page()!.querySelector<HTMLButtonElement>('button[data-crumb="project"]')!
    expect(inbox.textContent).toBe('Inbox')
    await click(inbox)
    await waitFor(() => !page() && !location.pathname.startsWith('/task/'))
    await r.unmount()
  })

  it('shows the parent chain, folds the middle into a menu, and u opens the nearest parent', async () => {
    const project = await createProject({ name: 'Work' })
    const budget = await createTask({ title: 'Draft the budget', project_id: project })
    const gather = await createTask({ title: 'Gather numbers', project_id: project, parent_id: budget })
    const ask = await createTask({ title: 'Ask finance', project_id: project, parent_id: gather })
    navigate({ view: 'task', id: ask })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => page()?.querySelector('[data-crumb="parent"]')?.textContent === 'Gather numbers')
    const crumbs = page()!.querySelector('[data-breadcrumb]')!
    expect(crumbs.tagName).toBe('NAV')
    expect(crumbs.getAttribute('aria-label')).toBe('Task path')
    expect(crumbs.querySelector('[data-crumb="project"]')!.textContent).toContain('Work')
    expect(crumbs.querySelector('[data-crumb="parent"]')!.textContent).toBe('Gather numbers')
    expect(crumbs.querySelector('[data-crumb="parent"]')!.getAttribute('data-parent-id')).toBe(gather)
    expect(crumbs.querySelector('[data-crumb="task"]')!.getAttribute('aria-current')).toBe('page')
    expect(crumbs.textContent).not.toContain('Draft the budget')
    await click(crumbs.querySelector<HTMLButtonElement>('[data-crumb="more"]')!)
    await waitFor(() => !!document.querySelector(`[role="menuitem"][data-parent-id="${budget}"]`))
    expect(document.querySelector('[data-overlay="sheet"]')).toBeNull()
    await click(document.querySelector<HTMLButtonElement>(`[role="menuitem"][data-parent-id="${budget}"]`)!)
    await waitFor(() => page()?.querySelector('[data-crumb="task"]')?.textContent === 'Draft the budget')
    expect(page()!.querySelector('[data-crumb="more"]')).toBeNull()
    expect(page()!.querySelector('[data-crumb="parent"]')).toBeNull()
    await r.unmount()
  })

  it('u on a task page opens the parent, and u in the title does not', async () => {
    const project = await createProject({ name: 'Work' })
    const budget = await createTask({ title: 'Draft the budget', project_id: project })
    const gather = await createTask({ title: 'Gather numbers', project_id: project, parent_id: budget })
    navigate({ view: 'task', id: gather })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => page()?.querySelector('[data-crumb="parent"]')?.textContent === 'Draft the budget')
    expect(page()!.querySelector('[data-crumb="more"]')).toBeNull()
    const title = page()!.querySelector<HTMLTextAreaElement>('[aria-label="Title"]')!
    await act(async () => { title.focus() })
    await key(title, 'u')
    expect(location.pathname).toBe(`/task/${gather}`)
    await key(document.body, 'u')
    await waitFor(() => location.pathname === `/task/${budget}`)
    await r.unmount()
  })

  it('the list keys work on the page: F2 edits the title, e the estimate, d the deadline, t the date, c completes (#4022)', async () => {
    const project = await createProject({ name: 'Work' })
    const id = await createTask({ title: 'Draft the budget', project_id: project })
    navigate({ view: 'task', id })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => title() === 'Draft the budget')
    const field = page()!.querySelector<HTMLTextAreaElement>('[aria-label="Title"]')!
    await key(document.body, 'F2')
    expect(document.activeElement).toBe(field)
    await key(field, 'Escape')
    await act(async () => { field.blur() })
    await key(document.body, 'e')
    const opened = (part: string) => page()!.querySelector(`[data-part="${part}"]`)?.getAttribute('aria-expanded') === 'true'
    await waitFor(() => opened('estimate'), 'the estimate editor')
    let last = 'estimate'
    for (const [k, part] of [['d', 'deadline'], ['t', 'due']] as const) {
      await click(page()!.querySelector<HTMLElement>(`[data-part="${last}"]`)!)
      await waitFor(() => !opened(last), 'closed')
      await act(async () => { (document.activeElement as HTMLElement | null)?.blur() })
      await key(document.body, k)
      await waitFor(() => opened(part), `the ${part} editor`)
      last = part
    }
    await r.unmount()
    navigate({ view: 'task', id })
    const r2 = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => title() === 'Draft the budget')
    await key(document.body, 'c')
    await waitFor(async () => !!(await db.tasks.get(id))?.completed_at, 'completed')
    await r2.unmount()
  })

  it('Back from a subtask opened on its parent’s page returns to the parent; Esc from it returns to the list (GitHub issue 1952)', async () => {
    const project = await createProject({ name: 'Work' })
    const budget = await createTask({ title: 'Draft the budget', project_id: project })
    const gather = await createTask({ title: 'Gather numbers', project_id: project, parent_id: budget })
    navigate({ view: 'project', id: project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Draft the budget'))
    await click(rowOpen('Draft the budget'))
    await waitFor(() => location.pathname === `/task/${budget}` && !!page())
    const subtask = () => [...page()!.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Gather numbers')
    await waitFor(() => !!subtask(), 'the subtask row')
    await click(subtask()!)
    await waitFor(() => location.pathname === `/task/${gather}` && title() === 'Gather numbers')
    await act(async () => history.back())
    await waitFor(() => location.pathname === `/task/${budget}` && title() === 'Draft the budget', 'Back shows the parent')
    await act(async () => history.forward())
    await waitFor(() => location.pathname === `/task/${gather}` && title() === 'Gather numbers', 'forward to the subtask')
    await key(document.body, 'Escape')
    await waitFor(() => location.pathname === `/project/${project}` && !page())
    // Esc went back to the list's own entry: Back leaves the list rather than reopening a task.
    await act(async () => history.back())
    await waitFor(() => location.pathname === '/', 'Back goes to the page before the list')
    await r.unmount()
  })

  it('a subtask opened from a parent the list did not hold steps through its siblings (#2135)', async () => {
    const project = await createProject({ name: 'Work' })
    const budget = await createTask({ title: 'Draft the budget', project_id: project })
    const gather = await createTask({ title: 'Gather numbers', project_id: project, parent_id: budget })
    const check = await createTask({ title: 'Check last year', project_id: project, parent_id: budget })
    navigate({ view: 'task', id: budget })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => title() === 'Draft the budget', 'the parent page')
    expect(position()).toBeUndefined()
    const subtask = () => [...page()!.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Gather numbers')
    await waitFor(() => !!subtask(), 'the subtask row')
    await click(subtask()!)
    await waitFor(() => location.pathname === `/task/${gather}` && position() === '1 / 2', 'its place among the siblings')
    expect(document.querySelector<HTMLButtonElement>('[data-task-prev]')!.disabled).toBe(true)
    await key(document.body, 'j')
    await waitFor(() => location.pathname === `/task/${check}` && position() === '2 / 2', 'the next sibling')
    expect(document.querySelector<HTMLButtonElement>('[data-task-next]')!.disabled).toBe(true)
    await act(async () => history.back())
    await waitFor(() => location.pathname === `/task/${budget}` && title() === 'Draft the budget', 'Back shows the parent')
    await r.unmount()
  })

  /** A project of three with a subtask under the second (the list shows it under its parent), opened from the second's page. */
  async function onSubtaskPage() {
    const { project, ids } = await projectOfThree()
    const sub = await createTask({ title: 'Oil the hinges', project_id: project, parent_id: ids[1] })
    navigate({ view: 'project', id: project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Fix the gate'))
    await click(rowOpen('Fix the gate'))
    await waitFor(() => location.pathname === `/task/${ids[1]}` && position() === '2 / 4')
    const row = () => [...page()!.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Oil the hinges')
    await waitFor(() => !!row(), 'the subtask row')
    await click(row()!)
    await waitFor(() => location.pathname === `/task/${sub}` && title() === 'Oil the hinges' && position() === '3 / 4')
    return { project, ids, sub, r }
  }

  it('Esc on the parent after Back from its subtask returns to the list in one step', async () => {
    const { project, ids, r } = await onSubtaskPage()
    await act(async () => history.back())
    await waitFor(() => location.pathname === `/task/${ids[1]}` && title() === 'Fix the gate' && position() === '2 / 4', 'Back shows the parent')
    await key(document.body, 'Escape')
    await waitFor(() => location.pathname === `/project/${project}` && !page())
    await waitFor(() => document.querySelector('[data-task-id][aria-current]')?.getAttribute('data-task-id') === ids[1])
    await act(async () => history.back())
    await waitFor(() => location.pathname === '/', 'Back goes to the page before the list')
    await r.unmount()
  })

  it('j and k on a subtask opened from its parent keep the place in the list, and Esc still returns in one step', async () => {
    const { project, ids, sub, r } = await onSubtaskPage()
    await key(document.body, 'j')
    await waitFor(() => location.pathname === `/task/${ids[2]}` && position() === '4 / 4')
    await key(document.body, 'k')
    await waitFor(() => location.pathname === `/task/${sub}` && position() === '3 / 4')
    await key(document.body, 'k')
    await waitFor(() => location.pathname === `/task/${ids[1]}` && position() === '2 / 4')
    await key(document.body, 'Escape')
    await waitFor(() => location.pathname === `/project/${project}` && !page())
    await act(async () => history.back())
    await waitFor(() => location.pathname === '/', 'Back goes to the page before the list')
    await r.unmount()
  })

  it('an older ?task= link opens the page over the page in the address, and Esc goes back there', async () => {
    const id = await createTask({ title: 'Renew the passport', due: { date: '2099-01-02' } })
    navigate({ view: 'upcoming' })
    history.replaceState(null, '', `/upcoming?task=${id}`)
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => location.pathname === `/task/${id}` && !!page())
    await key(document.body, 'Escape')
    await waitFor(() => location.pathname === '/upcoming' && !page())
    await r.unmount()
  })
})

describe('the docked panel path', () => {
  it('shows the same path and u opens the parent while focus is in the panel', async () => {
    const project = await createProject({ name: 'Work' })
    const budget = await createTask({ title: 'Draft the budget', project_id: project })
    const gather = await createTask({ title: 'Gather numbers', project_id: project, parent_id: budget })
    const ask = await createTask({ title: 'Ask finance', project_id: project, parent_id: gather })
    const row = (await db.projects.get(project))!
    const opened: string[] = []
    const r = await render(<TaskDetail taskId={ask} projects={[row]} labelMap={new Map()} onClose={() => {}} onOpen={(id) => opened.push(id)} />)
    const panel = () => document.querySelector('[data-detail-variant="panel"]')
    await waitFor(() => panel()?.querySelector('[data-crumb="parent"]')?.textContent === 'Gather numbers')
    const shown = panel()!
    expect(shown.querySelector('[data-crumb="project"]')!.textContent).toContain('Work')
    expect(shown.querySelector('[data-crumb="task"]')!.textContent).toBe('Ask finance')
    expect(shown.querySelector('[data-breadcrumb]')!.getAttribute('aria-label')).toBe('Task path')
    const parent = shown.querySelector<HTMLButtonElement>('[data-crumb="parent"]')!
    parent.focus()
    await key(parent, 'u')
    expect(opened).toEqual([gather])
    await r.unmount()
  })

  it('a task with no parent keeps the header it had', async () => {
    const id = await createTask({ title: 'Call the bank' })
    const r = await render(<TaskDetail taskId={id} projects={[]} labelMap={new Map()} onClose={() => {}} />)
    await waitFor(() => !!document.querySelector('[aria-label="Title"]'))
    expect(document.querySelector('[data-detail-variant="panel"] [data-breadcrumb]')).toBeNull()
    await r.unmount()
  })
})

describe('the facts column', () => {
  it('lists the facts with a value, offers the rest in one Add menu, and opens the same editor as the panel', async () => {
    const id = await createTask({ title: 'Call the plumber', priority: 2, due: { date: '2099-03-04' } })
    navigate({ view: 'task', id })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!page()?.querySelector('[data-facts]'))
    const facts = page()!.querySelector<HTMLElement>('[data-facts]')!
    const fact = (name: string) => facts.querySelector<HTMLElement>(`[data-fact="${name}"]`)
    // What is set, and no heading over rows that name themselves (task-facts-set-only).
    // A dated task without a project has none (inbox-means-unplaced): no "No project" row, Project is in Add.
    expect([...facts.querySelectorAll('[data-fact]')].map((el) => el.getAttribute('data-fact'))).toEqual(['due', 'priority'])
    expect(facts.querySelector('[data-fact-group] h3')).toBeNull()
    expect(fact('priority')!.textContent).toContain('Priority 2')
    expect(facts.querySelector('[data-part].text-faint')).toBeNull()
    // The rest is one Add menu.
    await click(facts.querySelector<HTMLElement>('[data-add-property] button[aria-haspopup="menu"]')!)
    const items = [...document.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent ?? '')
    for (const name of ['Start', 'Deadline', 'Reminder', 'Repeat', 'Estimate', 'Labels', 'Project', 'Parent task', 'Choose files…', 'Add a link…']) expect(items.some((l) => l.startsWith(name)), name).toBe(true)
    expect(items.some((l) => l.startsWith('Priority'))).toBe(false)
    await click([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.startsWith('Deadline'))!)
    // Its row shows while its editor is open, anchored there, on the Deadline segment.
    await waitFor(() => !!document.querySelector('[role="dialog"]') && !!fact('deadline'), 'the deadline editor and its row')
    expect(fact('deadline')!.querySelector('button')!.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelector('[role="dialog"] [aria-pressed="true"], [role="dialog"] [aria-checked="true"], [role="dialog"] [aria-selected="true"]')?.textContent).toContain('Deadline')
    // Closed without a date, the row leaves again and focus is back on Add.
    await key(document.activeElement as HTMLElement, 'Escape')
    await waitFor(() => !fact('deadline') && document.activeElement === facts.querySelector('[data-add-property] button[aria-haspopup="menu"]'), 'the row gone, focus on Add')
    await r.unmount()
  })

  it('a fact that is not optional (Priority) added and closed empty leaves too, with focus back on Add', async () => {
    const id = await createTask({ title: 'Call the plumber' })
    navigate({ view: 'task', id })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!page()?.querySelector('[data-facts] [data-add-property]'))
    const facts = page()!.querySelector<HTMLElement>('[data-facts]')!
    const add = () => facts.querySelector<HTMLElement>('[data-add-property] button[aria-haspopup="menu"]')!
    await click(add())
    await click([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.startsWith('Priority'))!)
    await waitFor(() => !!facts.querySelector('[data-fact="priority"]') && !!document.querySelector('[role="dialog"]'), 'the priority row and its editor')
    await key(document.activeElement as HTMLElement, 'Escape')
    await waitFor(() => !facts.querySelector('[data-fact="priority"]') && document.activeElement === add(), 'the row gone, focus on Add')
    await r.unmount()
  })
})

// These tests open tasks as pages: the side panel became the default with calm-precise-desktop (D6).
beforeEach(async () => { await setTaskOpen('page') })
