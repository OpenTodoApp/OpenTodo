// @vitest-environment happy-dom
// Custom fields in lists (OpenSpec custom-fields): badges on rows and board cards
// ("Field badges on a card", "More than three values"), a moved task shows only
// its new project's fields, and the columns layout ("Switch to columns",
// "Narrow screen").
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createField, setFieldValue } from '../lib/fields'
import { createProject, createTask, resetDeviceId, setTaskCompleted, updateTask } from '../lib/ops'
import { createSection, loadListColumns, saveViewMode } from '../lib/sections'
import { setListDisplay } from '../lib/listDisplay'
import { click, flush, render, mockFetch, noPublicLinks, spokenText, visibleText, minWidthPx, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'

// The project header asks the server for its public links.
beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => { vi.unstubAllGlobals() })

const original = window.matchMedia
let width = 1280
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  width = 1280
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= width, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
})
afterEach(() => { window.matchMedia = original })


const badgesOf = (c: HTMLElement, taskId: string) =>
  [...c.querySelectorAll(`[data-task-id="${taskId}"] [data-field-badge]`)].map((e) => e.textContent)

async function kitchen() {
  const pid = await createProject({ name: 'Kitchen' })
  const cost = await createField(pid, { name: 'Cost', type: 'number' })
  const status = await createField(pid, { name: 'Status', type: 'choice', options: 'Quote\nOrdered' })
  const paid = await createField(pid, { name: 'Paid', type: 'checkbox' })
  const client = await createField(pid, { name: 'Client', type: 'text' })
  const id = await createTask({ title: 'Tiles', project_id: pid })
  await setFieldValue(id, cost, 120)
  await setFieldValue(id, status, 'Ordered')
  await setFieldValue(id, paid, true)
  await setFieldValue(id, client, null)
  return { pid, cost, status, paid, client, id }
}

describe('field badges', () => {
  it('Field badges on a card: values in definition order, a checked box by name, nothing for an empty value', async () => {
    const { pid, id } = await kitchen()
    await saveViewMode(pid, 'board')
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => badgesOf(r.container, id).length === 3)
    expect(badgesOf(r.container, id)).toEqual(['Cost 120', 'Status Ordered', 'Paid'])
    // The name keeps the badge's muted tone, the value stands out in the default one; a checked box is its name alone.
    const values = [...r.container.querySelectorAll(`[data-task-id="${id}"] [data-field-badge] .text-default`)].map((e) => e.textContent)
    expect(values).toEqual(['120', 'Ordered'])
    expect(r.container.querySelector('[data-board]')).not.toBeNull()
    await r.unmount()
  })

  it('More than three values: three badges and "+2" whose accessible name lists the rest', async () => {
    const { pid, id, client } = await kitchen()
    const note = await createField(pid, { name: 'Note', type: 'text' })
    await setFieldValue(id, client, 'Acme')
    await setFieldValue(id, note, 'Grey')
    await saveViewMode(pid, 'board')
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => !!r.container.querySelector(`[data-task-id="${id}"] [data-field-more]`))
    expect(badgesOf(r.container, id)).toEqual(['Cost 120', 'Status Ordered', 'Paid'])
    const more = r.container.querySelector(`[data-task-id="${id}"] [data-field-more]`)!
    expect(visibleText(more)).toBe('+2')
    expect(spokenText(more)).toBe('2 more fields: Client Acme, Note Grey')
    await r.unmount()
  })

  it('a task moved to a project without the field shows no badge; the data keeps the value', async () => {
    const { id, cost } = await kitchen()
    const garden = await createProject({ name: 'Garden' })
    await updateTask(id, { project_id: garden })
    const r = await render(<TaskListView route={{ view: 'project', id: garden }} />)
    await waitFor(() => !!r.container.querySelector(`[data-task-id="${id}"]`))
    await flush()
    expect(badgesOf(r.container, id)).toEqual([])
    expect((await db.tasks.get(id))!.fields?.[cost]).toBe(120)
    await r.unmount()
  })
})


/** Columns on, from the project's display options (header-diet). */
async function columnsOn(root: HTMLElement) {
  await waitFor(() => !!root.querySelector('[data-page-header] [data-display-trigger]'), 'the display button')
  await click(root.querySelector('[data-page-header] [data-display-trigger]')!)
  await waitFor(() => !!document.querySelector('[data-columns-toggle] [role="switch"]'), 'the columns switch')
  await click(document.querySelector('[data-columns-toggle] [role="switch"]')!)
}
describe('columns layout', () => {
  it('A group bar in the table is a row of its own (subprojects-above-tasks: the Tasks bar, the Later bar)', async () => {
    const { pid, id } = await kitchen()
    await createProject({ name: 'Pantry', parent_id: pid })
    await createTask({ title: 'Paint later', project_id: pid, start: '2099-01-01' })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await columnsOn(r.container)
    await waitFor(() => !!r.container.querySelector(`[data-columns-row="${id}"]`) && !!r.container.querySelector('[role="table"] [data-group-header]'))
    const axe = (await import('axe-core')).default
    const res = await axe.run(r.container.querySelector('[role="table"]')!, { runOnly: ['aria-required-children', 'aria-required-parent'] })
    expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
    await r.unmount()
  })

  it('Switch to columns: header cells and per-type cells, remembered per project on this device', async () => {
    const { pid, id } = await kitchen()
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await columnsOn(r.container)
    await waitFor(() => !!r.container.querySelector('[role="table"]'))
    const headers = [...r.container.querySelectorAll('[role="columnheader"]')].map((e) => e.textContent)
    expect(headers).toEqual(['Task', 'Cost', 'Status', 'Paid', 'Client'])
    const row = r.container.querySelector(`[data-columns-row="${id}"]`)!
    expect([...row.querySelectorAll('[data-cell]')].map((e) => e.textContent)).toEqual(['120', 'Ordered', 'Yes', ''])
    // Cells replace the badges; the row keeps its controls.
    expect(badgesOf(r.container, id)).toEqual([])
    expect(row.querySelector('button[aria-label^="Complete "]')).not.toBeNull()
    expect(await loadListColumns(pid)).toBe(true)
    expect(await db.outbox.filter((o) => o.field.startsWith('list-columns')).count()).toBe(0)
    await r.unmount()
  })

  it('Narrow screen: no columns and no header row, values as badges', async () => {
    const { pid, id } = await kitchen()
    width = 390
    const { saveListColumns } = await import('../lib/sections')
    await saveListColumns(pid, true)
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => badgesOf(r.container, id).length === 3)
    expect(r.container.querySelector('[role="table"]')).toBeNull()
    expect(document.querySelector('[data-columns-toggle]')).toBeNull()
    await r.unmount()
  })

  it('Total row: sums open Number columns in the cells\' locale format, skips non-numbers, hides when empty', async () => {
    const pid = await createProject({ name: 'Bills' })
    const minimum = await createField(pid, { name: 'Minimum payment', type: 'number' })
    const hours = await createField(pid, { name: 'Hours', type: 'number' })
    const status = await createField(pid, { name: 'Status', type: 'choice', options: 'Due\nPaid' })
    const card = await createTask({ title: 'Visa', project_id: pid })
    const rent = await createTask({ title: 'Rent', project_id: pid })
    await setFieldValue(card, minimum, 1200)
    await setFieldValue(rent, minimum, 35.5)
    await setFieldValue(rent, status, 'Due')
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await columnsOn(r.container)
    await waitFor(() => !!r.container.querySelector('[data-columns-total]'))
    const total = r.container.querySelector('[data-columns-total]')!
    expect([...total.querySelectorAll('[role="cell"]')].map((e) => e.textContent)).toEqual(['Total', '1,235.5', '', ''])
    const amount = total.querySelector(`[data-total="${minimum}"]`)!
    expect(amount.className).toContain('tabular-nums')
    expect(total.className).toContain('text-muted')
    // A Number column with no value keeps its empty cell; hidden entirely when no task has a value.
    expect(total.querySelector(`[data-total="${hours}"]`)?.textContent).toBe('')
    await r.unmount()

    // A value that does not match the Number type is skipped; the valid one still sums.
    const other = await createProject({ name: 'Garden' })
    const cost = await createField(other, { name: 'Cost', type: 'number' })
    const seeds = await createTask({ title: 'Seeds', project_id: other })
    await setFieldValue(seeds, cost, 40)
    const soil = await createTask({ title: 'Soil', project_id: other })
    await setFieldValue(soil, cost, 'missing')
    const r2 = await render(<TaskListView route={{ view: 'project', id: other }} />)
    await columnsOn(r2.container)
    await waitFor(() => !!r2.container.querySelector('[data-columns-total]'))
    expect(r2.container.querySelector(`[data-columns-total] [data-total="${cost}"]`)?.textContent).toBe('40')
    await r2.unmount()

    // #4140: 10.1 + 20.2 is 30.3, not the float's 30.299999999999997.
    const sums = await createProject({ name: 'Groceries' })
    const amount2 = await createField(sums, { name: 'Amount', type: 'number' })
    await setFieldValue(await createTask({ title: 'Bread', project_id: sums }), amount2, 10.1)
    await setFieldValue(await createTask({ title: 'Milk', project_id: sums }), amount2, 20.2)
    const r4 = await render(<TaskListView route={{ view: 'project', id: sums }} />)
    await columnsOn(r4.container)
    await waitFor(() => !!r4.container.querySelector('[data-columns-total]'))
    expect(r4.container.querySelector(`[data-columns-total] [data-total="${amount2}"]`)?.textContent).toBe('30.3')
    await r4.unmount()

    const empty = await createProject({ name: 'Empty' })
    await createField(empty, { name: 'Cost', type: 'number' })
    await createTask({ title: 'Nothing yet', project_id: empty })
    const r3 = await render(<TaskListView route={{ view: 'project', id: empty }} />)
    await columnsOn(r3.container)
    await waitFor(() => !!r3.container.querySelector('[data-columns-row]'))
    expect(r3.container.querySelector('[data-columns-total]')).toBeNull()
    await r3.unmount()
  })

  it('Subtotal per section (#3498): under each section while two or more hold tasks, the total stays', async () => {
    const pid = await createProject({ name: 'Expenses' })
    const amount = await createField(pid, { name: 'Amount', type: 'number' })
    const a = await createSection(pid, 'Client A')
    const b = await createSection(pid, 'Client B')
    for (const [title, section, v] of [['Hotel', a, 120], ['Taxi', a, 30], ['Lunch', b, 25]] as const) {
      const id = await createTask({ title, project_id: pid, section_id: section })
      await setFieldValue(id, amount, v)
    }
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await columnsOn(r.container)
    await waitFor(() => r.container.querySelectorAll('[data-columns-subtotal]').length === 2, 'two subtotals')
    const subs = [...r.container.querySelectorAll('[data-columns-subtotal]')].map((e) => e.querySelector(`[data-total="${amount}"]`)?.textContent)
    expect(subs).toEqual(['150', '25'])
    expect(r.container.querySelector(`[data-columns-total] [data-total="${amount}"]`)?.textContent).toBe('175')
    await r.unmount()
  })

  it('On a phone (#3791): the total and each section subtotal as a line, names and sums', async () => {
    width = 390
    const pid = await createProject({ name: 'Expenses' })
    const amount = await createField(pid, { name: 'Amount', type: 'number' })
    await createField(pid, { name: 'Notes', type: 'text' })
    const a = await createSection(pid, 'Client A')
    const b = await createSection(pid, 'Client B')
    for (const [title, section, v] of [['Hotel', a, 120], ['Taxi', a, 30], ['Lunch', b, 25]] as const) {
      const id = await createTask({ title, project_id: pid, section_id: section })
      await setFieldValue(id, amount, v)
    }
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => r.container.querySelectorAll('[data-field-totals="section"]').length === 2, 'two subtotals')
    expect([...r.container.querySelectorAll('[data-field-totals="section"]')].map((e) => e.querySelector(`[data-total="${amount}"]`)?.textContent)).toEqual(['· Amount 150', '· Amount 25'])
    expect(r.container.querySelector('[data-field-totals="list"]')?.textContent).toBe('Total· Amount 175')
    expect(r.container.querySelector('[role="table"]')).toBeNull()
    await r.unmount()
  })

  it('Total row: counts open subtasks as shown and leaves completed tasks and their group out', async () => {
    const pid = await createProject({ name: 'Cards' })
    const minimum = await createField(pid, { name: 'Minimum payment', type: 'number' })
    const parent = await createTask({ title: 'Visa', project_id: pid })
    const child = await createTask({ title: 'Interest', project_id: pid, parent_id: parent })
    const done = await createTask({ title: 'Old card', project_id: pid })
    await setFieldValue(parent, minimum, 100)
    await setFieldValue(child, minimum, 40)
    await setFieldValue(done, minimum, 50)
    await setTaskCompleted(done, true)
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await columnsOn(r.container)
    await waitFor(() => r.container.querySelector(`[data-columns-total] [data-total="${minimum}"]`)?.textContent === '140')
    // The total sits under the open rows, before the Completed group.
    const order = [...r.container.querySelectorAll('[data-columns-total], [data-completed-group]')]
      .map((e) => (e.hasAttribute('data-columns-total') ? 'total' : 'completed'))
    expect(order).toEqual(['total', 'completed'])
    // Folding the parent hides its subtask from the list and from the total.
    await click(r.container.querySelector(`[data-columns-row="${parent}"] button[aria-label="Collapse subtasks"]`)!)
    await waitFor(() => r.container.querySelector(`[data-columns-total] [data-total="${minimum}"]`)?.textContent === '100')
    await r.unmount()
  })

  it('is not offered when the project has no fields', async () => {
    const pid = await createProject({ name: 'Garden' })
    await createTask({ title: 'Seeds', project_id: pid })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => !!r.container.querySelector('[data-task-id]'))
    await click(r.container.querySelector('[data-page-header] [data-display-trigger]')!)
    await waitFor(() => !!document.querySelector('[data-display-layout]'), 'the display options')
    expect(document.querySelector('[data-columns-toggle]')).toBeNull()
    await r.unmount()
  })
})
