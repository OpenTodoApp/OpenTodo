// @vitest-environment happy-dom
// The person's layout of a task's fields on the docked panel and the task page
// (OpenSpec change task-fields): Always fields shown while empty, Hidden ones left
// out of Add, the fields in the person's order, and Customise fields… at the end of Add.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { db } from '../../lib/db'
import { createProject, createTask, mutate } from '../../lib/ops'
import type { Label, Project, Task } from '../../lib/types'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { click, flush, key, render } from '../../ui/test-utils'
import { TaskFacts } from './TaskFacts'
import { open, ME, setupTaskDetailTests, waitFor } from './taskDetail.testkit'

setupTaskDetailTests()

const LAYOUT = '+start,+do,+deadline,+labels,reminder,project,-estimate'
const layout = async (value: string) => {
  await mutate('user_prefs', USER_PREFS_ID, { task_fields: value })
  await waitFor(async () => ((await db.userPrefs.toArray()) as { task_fields?: string }[]).some((r) => r.task_fields === value), 'the layout')
}
const today = '2026-10-14'

describe('task fields on the docked panel', () => {
  it('without a layout the panel is unchanged', async () => {
    const id = await createTask({ title: 'Renew passport', due: { date: today } })
    const view = await open(id)
    expect(view.row('when')).toBeNull()
    expect(view.row('deadline')).toBeNull()
    expect(view.row('reminders')).toBeNull()
    expect([...view.container.querySelectorAll('[data-facet]')].map((l) => l.getAttribute('data-facet'))).toEqual(['where', 'when', 'how'])
    await view.unmount()
  })

  it('Always fields are parts while empty, in the order chosen, and the lines follow their first field', async () => {
    await layout(LAYOUT)
    const pid = await createProject({ name: 'Casa' })
    const id = await createTask({ title: 'Renew passport', due: { date: today }, project_id: pid, priority: 2 })
    const view = await open(id)
    await waitFor(() => !!view.row('when') && !!view.row('deadline') && !!view.row('labels'), 'the Always parts')
    expect([...view.container.querySelectorAll('[data-facet]')].map((l) => l.getAttribute('data-facet'))).toEqual(['when', 'labels', 'where', 'how'])
    const when = view.container.querySelector('[data-facet="when"]')!
    expect([...when.querySelectorAll('[data-part]')].map((p) => p.getAttribute('data-part'))).toEqual(['when', 'due', 'deadline'])
    await view.unmount()
  })

  it('Add leaves out the Always and the Hidden fields and ends with Customise fields…', async () => {
    await layout(LAYOUT)
    const id = await createTask({ title: 'Renew passport' })
    const view = await open(id)
    await waitFor(() => !!view.row('deadline'), 'the layout read')
    const items = (await view.addItems()).map((i) => i.textContent ?? '')
    expect(items.some((l) => l.startsWith('Deadline'))).toBe(false)
    expect(items.some((l) => l.startsWith('Start'))).toBe(false)
    expect(items.some((l) => l.startsWith('Labels'))).toBe(false)
    expect(items.some((l) => l.startsWith('Estimate'))).toBe(false)
    expect(items.some((l) => l.startsWith('Repeat'))).toBe(true)
    expect(items.at(-1)).toContain('Customise fields…')
    await click([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].at(-1)!)
    await waitFor(() => location.pathname === '/settings/appearance/layout', 'the settings page')
    await view.unmount()
  })

  it('a Hidden field with a value still shows', async () => {
    await layout(LAYOUT)
    const id = await createTask({ title: 'Report', estimate_minutes: 30 })
    const view = await open(id)
    await waitFor(() => !!view.row('estimate'), 'the estimate part')
    await view.unmount()
  })

  it('a viewer sees only what is set', async () => {
    await layout(LAYOUT)
    const id = await createTask({ title: 'Shared', due: { date: today } })
    const view = await open(id, { readOnly: true })
    await flush()
    expect(view.row('deadline')).toBeNull()
    expect(view.row('when')).toBeNull()
    await view.unmount()
  })
})

describe('task fields on the task page', () => {
  const page = async (id: string) => {
    const task = (await db.tasks.get(id)) as Task
    const projects = (await db.projects.toArray()) as Project[]
    const r = await render(<TaskFacts task={task} userId={ME} readOnly={false} projects={projects} labelMap={new Map<string, Label>()} childCount={0} />)
    await flush()
    return r
  }
  const facts = (r: Awaited<ReturnType<typeof page>>) => [...r.container.querySelectorAll('[data-fact]')].map((f) => f.getAttribute('data-fact'))

  it('reads the facts as one group in the order chosen, Always rows included', async () => {
    await layout(LAYOUT)
    const pid = await createProject({ name: 'Casa' })
    const id = await createTask({ title: 'Renew passport', due: { date: today }, project_id: pid })
    const r = await page(id)
    await waitFor(() => facts(r).includes('deadline'), 'the layout read')
    expect(facts(r)).toEqual(['when', 'due', 'deadline', 'labels', 'project'])
    expect(r.container.querySelectorAll('[data-fact-group]')).toHaveLength(1)
    await click(r.container.querySelector<HTMLElement>('[data-add-property] button[aria-haspopup="menu"]')!)
    const items = [...document.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent ?? '')
    expect(items.some((l) => l.startsWith('Estimate'))).toBe(false)
    expect(items.at(-1)).toContain('Customise fields…')
    await key(document.activeElement!, 'Escape')
    await r.unmount()
  })

  it('without a layout keeps the four groups and only what is set', async () => {
    const id = await createTask({ title: 'Plain', due: { date: today } })
    const r = await page(id)
    await waitFor(() => facts(r).includes('due'), 'the facts')
    expect(facts(r)).not.toContain('deadline')
    expect(facts(r)).not.toContain('reminders')
    await r.unmount()
  })
})
