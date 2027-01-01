// @vitest-environment happy-dom
// Empty sections hidden in a project's List (OpenSpec change hide-empty-sections, Factory
// OT-1486, issue #3789): Display options → Empty sections → Hide leaves out the sections with
// nothing in them, one line says how many and shows them again, a section comes back as soon as
// something is in it, one added during the visit stays, the board keeps every column.
import 'fake-indexeddb/auto'
import { useMemo } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { createSection, saveViewMode } from '../lib/sections'
import { setListDisplay } from '../lib/listDisplay'
import { flatRow, hideEmptySections, type ListGroup } from '../lib/listGroups'
import type { Section, Task } from '../lib/types'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'
import { GroupedList, useRowRenderer, type RowContext } from './task-list/ListGroups'
import type { RowActions } from './task-list/TaskListRow'

beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => { vi.unstubAllGlobals() })
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})

const headings = (c: HTMLElement) => [...c.querySelectorAll('[data-section-heading]')].map((h) => h.querySelector('[data-group-label]')?.textContent)
const line = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-empty-sections]')

/** "Groceries" with Fruit and Dairy holding items, Bakery, Frozen and Drinks empty. */
async function groceries() {
  const pid = await createProject({ name: 'Groceries' })
  const ids: Record<string, string> = {}
  for (const name of ['Fruit', 'Bakery', 'Dairy', 'Frozen', 'Drinks']) ids[name] = await createSection(pid, name)
  await createTask({ title: 'Apples', project_id: pid, section_id: ids.Fruit })
  await createTask({ title: 'Milk', project_id: pid, section_id: ids.Dairy })
  return { pid, ids }
}

describe('Empty sections in a project list', () => {
  it('Default unchanged: every section shows and no line', async () => {
    const { pid } = await groceries()
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => headings(r.container).length === 5)
    expect(headings(r.container)).toEqual(['Fruit', 'Bakery', 'Dairy', 'Frozen', 'Drinks'])
    expect(line(r.container)).toBeNull()
    await r.unmount()
  })

  it('Grocery list with empty aisles: Hide leaves them out and says how many; the choice is stored on the personal prefs', async () => {
    const { pid } = await groceries()
    await setListDisplay({ kind: 'project', id: pid }, { hideEmptySections: true })
    expect(((await db.prefs.get(pid)) as Record<string, unknown> | undefined)?.empty_sections).toBe('hidden')
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => line(r.container) !== null)
    expect(headings(r.container)).toEqual(['Fruit', 'Dairy'])
    expect(line(r.container)!.textContent).toContain('3 empty sections')
    await r.unmount()
  })

  it('Bring them back: Show puts them in their places, Hide folds them away again', async () => {
    const { pid } = await groceries()
    await setListDisplay({ kind: 'project', id: pid }, { hideEmptySections: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => line(r.container) !== null)
    const button = () => line(r.container)!.querySelector<HTMLButtonElement>('button')!
    expect(button().getAttribute('aria-expanded')).toBe('false')
    await click(button())
    await waitFor(() => headings(r.container).length === 5)
    expect(headings(r.container)).toEqual(['Fruit', 'Bakery', 'Dairy', 'Frozen', 'Drinks'])
    expect(button().textContent).toBe('Hide')
    await click(button())
    await waitFor(() => headings(r.container).length === 2)
    await r.unmount()
  })

  it('A section fills up: it comes back with its task and the count drops', async () => {
    const { pid, ids } = await groceries()
    await setListDisplay({ kind: 'project', id: pid }, { hideEmptySections: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => line(r.container) !== null)
    await createTask({ title: 'Bread', project_id: pid, section_id: ids.Bakery })
    await waitFor(() => headings(r.container).length === 3)
    expect(headings(r.container)).toEqual(['Fruit', 'Bakery', 'Dairy'])
    expect(line(r.container)!.textContent).toContain('2 empty sections')
    await r.unmount()
  })

  it('A new section stays, empty, until the list is left', async () => {
    const { pid } = await groceries()
    await setListDisplay({ kind: 'project', id: pid }, { hideEmptySections: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => line(r.container) !== null)
    await createSection(pid, 'Household')
    await waitFor(() => headings(r.container).includes('Household'))
    expect(line(r.container)!.textContent).toContain('3 empty sections')
    await r.unmount()
    // Opened again, it is one of the empty sections.
    const again = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => line(again.container)?.textContent?.includes('4 empty sections') === true)
    expect(headings(again.container)).toEqual(['Fruit', 'Dairy'])
    await again.unmount()
  })

  it('Board unchanged: every section is a column', async () => {
    const { pid } = await groceries()
    await setListDisplay({ kind: 'project', id: pid }, { hideEmptySections: true })
    await saveViewMode(pid, 'board')
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    const columns = () => [...r.container.querySelectorAll('[data-column]')].map((c) => c.textContent ?? '')
    await waitFor(() => ['Bakery', 'Frozen', 'Drinks'].every((name) => columns().some((c) => c.includes(name))), 'the empty columns')
    expect(line(r.container)).toBeNull()
    await r.unmount()
  })
})

// ------------------------------------------------------------ while a task is dragged

const noop = () => {}
const actions: RowActions = { toggle: noop, toggleCollapse: noop, open: noop, openPage: noop, editTitle: noop, tick: noop, drag: noop, grip: noop, gripTap: noop, more: noop, expand: noop, context: noop, contextAt: noop }
const NONE = new Set<string>()
const context: RowContext = {
  view: 'project', projectMap: new Map(), labelMap: new Map(), memberMap: new Map(), selectedId: null, progress: new Map(), blocked: new Map(),
  habits: new Map(), isReadOnly: () => false, board: false, manual: true, treeView: true, dropAt: null, draggingId: null, ticked: NONE, showCheckbox: false,
  fieldColumns: false, projectFieldDefs: [], siblingPos: new Map(), timeColumn: false, actions, addingUnder: null, onCloseSubtask: noop, subtaskAddOpen: null, openSubtaskAdd: noop, subtaskAddEnds: new Map(),
}
const section = (id: string): Section => ({ id, name: id, project_id: 'p', position: 1, created_at: 1 } as Section)
const task = (id: string, sectionId: string): Task => ({ id, title: id, notes: '', project_id: 'p', section_id: sectionId, parent_id: null, position: 1, priority: 4, due: null, deadline: null, start: null, labels: [], completed_at: null, deleted_at: null, created_at: 1, updated_at: 1, assignee_id: null } as unknown as Task)
const sectionGroup = (id: string, tasks: Task[]): ListGroup => ({ key: `section:${id}`, heading: id, section: section(id), count: tasks.length, rows: tasks.map((x) => flatRow(x)) })

function List({ dragging }: { dragging: boolean }) {
  const renderRow = useRowRenderer(context)
  const groups = useMemo(() => hideEmptySections([sectionGroup('Dairy', [task('Milk', 'Dairy')]), sectionGroup('Frozen', [])],
    { projectId: 'p', open: false, done: new Map(), keep: () => false }), [])
  return <GroupedList groups={groups} view="inbox" fieldColumns={false} projectFieldDefs={[]} editable={false} dragging={dragging}
    renderRow={renderRow} addingTo={null} setAddingTo={noop} onToggleSection={noop} doneBySection={new Map()}
    revealed={NONE} onReveal={noop} toggleCollapsed={noop} collapsedGroups={NONE} projects={[]} labels={[]} />
}

describe('Empty sections while a task is dragged', () => {
  it('Drop into an empty section: hidden sections show as drop targets during the drag', async () => {
    const r = await render(<List dragging={false} />)
    expect(headings(r.container)).toEqual(['Dairy'])
    await r.rerender(<List dragging />)
    expect(headings(r.container)).toEqual(['Dairy', 'Frozen'])
    expect(r.container.querySelector('[data-drop-target="section:Frozen"]')).not.toBeNull()
    await r.unmount()
  })
})
