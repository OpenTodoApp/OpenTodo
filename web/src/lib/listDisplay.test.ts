// Display options of project and label pages (OpenSpec change list-display-options):
// reading the stored options with their defaults, writing them as ops, and the
// groups and order a project's list and a label's page show with them.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { currentDateTime } from './dates'
import { db, useDatabase } from './db'
import { defaultListDisplay, isDefaultDisplay, listDisplayOf, listSortOptions, resetListDisplay, setListDisplay } from './listDisplay'
import { listGroups, sectionBuckets, type GroupInput } from './listGroups'
import { buildTaskTree } from './subtasks'
import { fieldSortBy, type FieldDef, type Label, type Op, type Project, type Section, type Task } from './types'
import { compareTasks } from './views'
import { createField } from './fields'
import { applyOps, createProject, getDeviceId, mutate, resetDeviceId } from './ops'

const TODAY = '2026-10-14'
let n = 0
function task(over: Partial<Task> = {}): Task {
  n++
  return {
    id: over.id ?? `t${n}`, title: over.title ?? `Task ${n}`, notes: '', project_id: 'p', section_id: null, parent_id: null, position: n,
    priority: 4, due: null, deadline: null, start: null, labels: [], completed_at: null, deleted_at: null, created_at: n, updated_at: n,
    assignee_id: null, ...over,
  } as Task
}
const label = (id: string, position: number) => ({ id, name: id, color: '#000', position, created_at: 0, deleted_at: null }) as Label
const section = (id: string, position: number) => ({ id, project_id: 'p', name: id, position, deleted_at: null }) as Section

function projectInput(tasks: Task[], over: Partial<GroupInput> = {}, sections: Section[] = []): GroupInput {
  const tree = buildTaskTree(tasks)
  const proj = { id: 'p', name: 'P', position: 1, archived: false, deleted_at: null } as Project
  return {
    view: 'project', tasks, laterTasks: [], tree, today: TODAY, resolved: currentDateTime(), collapsed: new Set(), blocked: new Set(),
    taskMap: new Map(tasks.map((x) => [x.id, x])), projects: [proj], projectMap: new Map([['p', proj]]), board: false, columns: [],
    buckets: sectionBuckets('p', tree, sections), sectionCount: sections.length, collapsedSections: [], logbook: null, ...over,
  }
}
const titles = (g: { rows: { task: Task }[] }) => g.rows.map((r) => r.task.title)

describe('listDisplayOf', () => {
  it('reads missing, empty and unknown values as the page default', () => {
    expect(listDisplayOf('project', null)).toEqual({ groupBy: 'section', sortBy: 'position', sortDir: 'asc', rowLayout: 'line', showCompleted: true, completedInPlace: false, hidden: [], subProjects: false, undatedFirst: false, hideEmptySections: false })
    expect(listDisplayOf('label', { group_by: '', sort_by: 'colour', sort_dir: 'up' }, 'detailed')).toEqual({ groupBy: 'project', sortBy: 'position', sortDir: 'asc', rowLayout: 'detailed', showCompleted: true, hidden: [], undatedFirst: false })
    // The page's own layout wins over the account's.
    expect(listDisplayOf('label', { row_layout: 'line' }, 'detailed').rowLayout).toBe('line')
    // A label page has no sections and no grouping by label; a project groups by project with its sub-projects (#4064).
    expect(listDisplayOf('label', { group_by: 'section' }).groupBy).toBe('project')
    expect(listDisplayOf('project', { group_by: 'project' }).groupBy).toBe('project')
    expect(listDisplayOf('project', { group_by: 'day' }).groupBy).toBe('section')
    expect(listDisplayOf('project', { group_by: 'priority', sort_by: 'deadline', sort_dir: 'desc' })).toEqual({ groupBy: 'priority', sortBy: 'deadline', sortDir: 'desc', rowLayout: 'line', showCompleted: true, completedInPlace: false, hidden: [], subProjects: false, undatedFirst: false, hideEmptySections: false })
    expect(listDisplayOf('project', { sort_by: fieldSortBy('cccccccc-cccc-4ccc-8ccc-cccccccccccc') }).sortBy).toBe(fieldSortBy('cccccccc-cccc-4ccc-8ccc-cccccccccccc'))
    expect(listDisplayOf('project', { sort_by: 'field:' }).sortBy).toBe('position')
    // urgency-sort: offered on project, label and Inbox pages; Today and Upcoming keep their own orders.
    expect(listDisplayOf('project', { sort_by: 'urgency' }).sortBy).toBe('urgency')
    expect(listDisplayOf('label', { sort_by: 'urgency' }).sortBy).toBe('urgency')
    expect(listDisplayOf('inbox', { inbox_sort_by: 'urgency' }).sortBy).toBe('urgency')
    expect(listDisplayOf('today', { today_sort_by: 'urgency' }).sortBy).toBe('due')
    // group-by-deadline: offered wherever a page groups, Upcoming excepted (its days are its groups).
    expect(listDisplayOf('project', { group_by: 'deadline' }).groupBy).toBe('deadline')
    expect(listDisplayOf('label', { group_by: 'deadline' }).groupBy).toBe('deadline')
    expect(listDisplayOf('today', { today_group_by: 'deadline' }).groupBy).toBe('deadline')
    expect(listDisplayOf('inbox', { inbox_group_by: 'deadline' }).groupBy).toBe('deadline')
    expect(listDisplayOf('upcoming', { upcoming_group_by: 'deadline' }).groupBy).toBe('none')
    expect(isDefaultDisplay('project', defaultListDisplay('project'))).toBe(true)
    expect(isDefaultDisplay('label', { groupBy: 'project', sortBy: 'title', sortDir: 'asc', rowLayout: 'line' })).toBe(false)
  })
})

describe('setListDisplay', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('writes a project choice to the personal prefs row and a label choice to the label, one op per field', async () => {
    await setListDisplay({ kind: 'project', id: 'p1' }, { groupBy: 'priority', sortBy: 'due' })
    expect(await db.prefs.get('p1')).toMatchObject({ group_by: 'priority', sort_by: 'due' })
    const ops = await db.outbox.toArray()
    expect(ops.map((o) => `${o.entity}.${o.field}`).sort()).toEqual(['project_prefs.group_by', 'project_prefs.sort_by'])
    await db.labels.put(label('l1', 1))
    await setListDisplay({ kind: 'label', id: 'l1' }, { sortDir: 'desc' })
    expect(await db.labels.get('l1')).toMatchObject({ name: 'l1', sort_dir: 'desc' })
    await setListDisplay({ kind: 'project', id: 'p1' }, { sortBy: fieldSortBy('cccccccc-cccc-4ccc-8ccc-cccccccccccc') })
    expect(await db.prefs.get('p1')).toMatchObject({ sort_by: fieldSortBy('cccccccc-cccc-4ccc-8ccc-cccccccccccc') })
  })

  it('stores only the field definition ID in the sync sort operation', async () => {
    const projectId = await createProject({ name: 'Home' })
    const fieldName = 'Salary review'
    const fieldId = await createField(projectId, { name: fieldName, type: 'number' })
    const sortBy = fieldSortBy(fieldId)
    await setListDisplay({ kind: 'project', id: projectId }, { sortBy })

    const op = (await db.outbox.toArray()).findLast((candidate) => candidate.entity === 'project_prefs' && candidate.entityId === projectId && candidate.field === 'sort_by')
    expect(op?.value).toBe(sortBy)
    expect(JSON.stringify(op)).not.toContain(fieldName)
  })
})

describe('compareTasks by deadline', () => {
  it('puts tasks without a deadline last in either direction', () => {
    const a = task({ title: 'A', deadline: '2026-10-20' })
    const b = task({ title: 'B', deadline: '2026-10-15' })
    const none = task({ title: 'None' })
    expect([none, a, b].sort(compareTasks('deadline', 'asc')).map((x) => x.title)).toEqual(['B', 'A', 'None'])
    expect([none, b, a].sort(compareTasks('deadline', 'desc')).map((x) => x.title)).toEqual(['A', 'B', 'None'])
  })
})

describe('No date first (GitHub issue #3264)', () => {
  it('reads and writes the option where it is offered, and only there', async () => {
    expect(listDisplayOf('project', { undated: 'first' }).undatedFirst).toBe(true)
    expect(listDisplayOf('label', { undated: 'last' }).undatedFirst).toBe(false)
    expect(listDisplayOf('inbox', { inbox_undated: 'first' }).undatedFirst).toBe(true)
    expect(listDisplayOf('today', {}).undatedFirst).toBeUndefined()
    expect(listDisplayOf('upcoming', {}).undatedFirst).toBeUndefined()
    expect(isDefaultDisplay('project', { ...defaultListDisplay('project'), undatedFirst: true }, 'line')).toBe(false)
    await db.delete()
    await db.open()
    await setListDisplay({ kind: 'project', id: 'p1' }, { undatedFirst: true })
    expect(await db.prefs.get('p1')).toMatchObject({ undated: 'first' })
    await setListDisplay({ kind: 'project', id: 'p1' }, { undatedFirst: false })
    expect(await db.prefs.get('p1')).toMatchObject({ undated: '' })
  })

  it('puts tasks without a due date, and their group, first', () => {
    const late = task({ title: 'Late', due: { date: '2026-10-20' } })
    const soon = task({ title: 'Soon', due: { date: '2026-10-15' } })
    const none = task({ title: 'None' })
    expect([late, none, soon].sort(compareTasks('due', 'asc', { projects: [], undatedFirst: true })).map((x) => x.title)).toEqual(['None', 'Soon', 'Late'])
    expect([late, none, soon].sort(compareTasks('due', 'desc', { projects: [], undatedFirst: true })).map((x) => x.title)).toEqual(['None', 'Late', 'Soon'])
    const d1 = task({ title: 'D1', deadline: '2026-10-16' })
    expect([d1, none].sort(compareTasks('deadline', 'asc', { projects: [], undatedFirst: true })).map((x) => x.title)).toEqual(['None', 'D1'])
    const sorted = listGroups({ ...projectInput([late, none, soon]), display: { groupBy: 'section', sortBy: 'due', sortDir: 'asc', rowLayout: 'line', undatedFirst: true } })
    expect(sorted.flatMap(titles)).toEqual(['None', 'Soon', 'Late'])
    const grouped = listGroups({ ...projectInput([late, none, soon]), display: { groupBy: 'due', sortBy: 'position', sortDir: 'asc', rowLayout: 'line', undatedFirst: true } })
    expect(titles(grouped[0])).toEqual(['None'])
    const usual = listGroups({ ...projectInput([late, none, soon]), display: { groupBy: 'due', sortBy: 'position', sortDir: 'asc', rowLayout: 'line' } })
    expect(titles(usual[usual.length - 1])).toEqual(['None'])
  })
})

describe('project list with display options', () => {
  it('sorts roots by a custom field across its project and keeps children attached', () => {
    const field: FieldDef = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', name: 'WSJF', project_id: 'p', type: 'number', options: '', position: 0, created_at: 0, deleted_at: null, _clock: {} }
    const parent = task({ title: 'Parent', fields: { 'cccccccc-cccc-4ccc-8ccc-cccccccccccc': 10 } })
    const child = task({ title: 'Child', parent_id: parent.id, fields: { 'cccccccc-cccc-4ccc-8ccc-cccccccccccc': 100 } })
    const sibling = task({ title: 'Sibling', fields: { 'cccccccc-cccc-4ccc-8ccc-cccccccccccc': 2 } })
    const empty = task({ title: 'Empty' })
    const parked = task({ title: 'Parked', start: 'someday', fields: { 'cccccccc-cccc-4ccc-8ccc-cccccccccccc': 1 } })
    const g = listGroups({
      ...projectInput([parent, child, sibling, empty], { laterTasks: [parked] }), fields: [field],
      display: { groupBy: 'section', sortBy: fieldSortBy('cccccccc-cccc-4ccc-8ccc-cccccccccccc'), sortDir: 'asc', rowLayout: 'line' },
    })
    expect(g.map((group) => [group.key, titles(group)])).toEqual([['all', ['Sibling', 'Parent', 'Child', 'Empty']], ['later', ['Parked']]])
  })

  it('orders roots by urgency, most urgent first when ascending, subtasks under their parent and Later at the end', () => {
    const scores: Record<string, number | null> = { Low: 1, High: 20, Mid: 5, Child: 99, Done: null }
    const low = task({ title: 'Low' })
    const high = task({ title: 'High' })
    const child = task({ title: 'Child', parent_id: high.id })
    const mid = task({ title: 'Mid' })
    const parked = task({ title: 'Parked', start: 'someday' })
    const score = (x: Task) => scores[x.title] ?? null
    const input = { ...projectInput([low, high, child, mid], { laterTasks: [parked] }), score }
    const asc = listGroups({ ...input, display: { groupBy: 'section', sortBy: 'urgency', sortDir: 'asc', rowLayout: 'line' } })
    expect(asc.map((g) => [g.key, titles(g)])).toEqual([['all', ['High', 'Child', 'Mid', 'Low']], ['later', ['Parked']]])
    const desc = listGroups({ ...input, display: { groupBy: 'section', sortBy: 'urgency', sortDir: 'desc', rowLayout: 'line' } })
    expect(desc.flatMap(titles)).toEqual(['Low', 'Mid', 'High', 'Child', 'Parked'])
    // Without the scorer (never on screen) the order reads as due date, not as reversed manual order.
    const none = listGroups({ ...projectInput([low, high, mid]), display: { groupBy: 'section', sortBy: 'urgency', sortDir: 'asc', rowLayout: 'line' } })
    expect(none.flatMap(titles)).toEqual(['Low', 'High', 'Mid'])
  })

  it('falls back to manual order when a project field sort is unavailable', () => {
    const manualFirst = task({ title: 'Manual first', position: 1, due: { date: '2026-10-20' } })
    const manualSecond = task({ title: 'Manual second', position: 2, due: { date: '2026-10-10' } })
    const g = listGroups({
      ...projectInput([manualFirst, manualSecond]),
      display: { groupBy: 'section', sortBy: fieldSortBy('ffffffff-ffff-4fff-8fff-ffffffffffff'), sortDir: 'desc', rowLayout: 'line' },
    })
    expect(g.flatMap(titles)).toEqual(['Manual first', 'Manual second'])
  })

  it('keeps sections and manual order by default, and orders each section when an order is chosen', () => {
    const s1 = section('s1', 1)
    const late = task({ title: 'Late', priority: 3, section_id: 's1' })
    const urgent = task({ title: 'Urgent', priority: 1, section_id: 's1' })
    const loose = task({ title: 'Loose' })
    const base = projectInput([late, urgent, loose], {}, [s1])
    expect(listGroups(base).map((g) => [g.key, titles(g)])).toEqual([['section:', ['Loose']], ['section:s1', ['Late', 'Urgent']]])
    const byPriority = listGroups({ ...base, display: { groupBy: 'section', sortBy: 'priority', sortDir: 'desc', rowLayout: 'line' } })
    expect(byPriority.map((g) => [g.key, titles(g)])).toEqual([['section:', ['Loose']], ['section:s1', ['Urgent', 'Late']]])
  })

  it('groups by priority with subtasks under their parent, and ungrouped ignores sections', () => {
    const s1 = section('s1', 1)
    const parent = task({ title: 'Parent', priority: 2, section_id: 's1' })
    const child = task({ title: 'Child', priority: 4, parent_id: parent.id })
    const other = task({ title: 'Other', priority: 4 })
    const base = projectInput([parent, child, other], {}, [s1])
    const grouped = listGroups({ ...base, display: { groupBy: 'priority', sortBy: 'position', sortDir: 'asc', rowLayout: 'line' } })
    expect(grouped.map((g) => [g.heading, titles(g)])).toEqual([['Priority 2', ['Parent', 'Child']], ['No priority', ['Other']]])
    expect(grouped[0].rows[1]).toMatchObject({ depth: 1, parent: parent.id })
    const flat = listGroups({ ...base, display: { groupBy: 'none', sortBy: 'title', sortDir: 'asc', rowLayout: 'line' } })
    expect(flat.map((g) => [g.key, titles(g)])).toEqual([['all', ['Other', 'Parent', 'Child']]])
  })

  it('groups by label with each task once, under its first label in label order', () => {
    const both = task({ title: 'Both', labels: ['l2', 'l1'] })
    const none = task({ title: 'Bare' })
    const g = listGroups({ ...projectInput([both, none]), labels: [label('l2', 2), label('l1', 1)], display: { groupBy: 'label', sortBy: 'position', sortDir: 'asc', rowLayout: 'line' } })
    expect(g.map((x) => [x.heading, titles(x)])).toEqual([['l1', ['Both']], ['No label', ['Bare']]])
    expect(g[0].named).toBe(true)
  })

  it('groups by do date in the view order of headings', () => {
    const today = task({ title: 'Now', due: { date: TODAY } })
    const later = task({ title: 'Later', due: { date: '2026-10-30' } })
    const undated = task({ title: 'Undated' })
    const g = listGroups({ ...projectInput([undated, later, today]), display: { groupBy: 'due', sortBy: 'position', sortDir: 'asc', rowLayout: 'line' } })
    expect(g.map((x) => x.key)).toEqual(['today', '2026-10-30', 'none'])
  })

  it('groups by deadline with subtasks under their parent and Later at the end (group-by-deadline)', () => {
    const parent = task({ title: 'Parent', deadline: '2026-10-30' })
    const child = task({ title: 'Child', parent_id: parent.id })
    const late = task({ title: 'Late', deadline: '2026-10-01', priority: 1 })
    const late2 = task({ title: 'Late p4', deadline: '2026-10-13' })
    const bare = task({ title: 'Bare', due: { date: TODAY } })
    const parked = task({ title: 'Parked', start: 'someday', deadline: TODAY })
    const base = projectInput([parent, child, late2, late, bare], { laterTasks: [parked] })
    const g = listGroups({ ...base, display: { groupBy: 'deadline', sortBy: 'priority', sortDir: 'desc', rowLayout: 'line' } })
    expect(g.map((x) => [x.key, x.heading, titles(x)])).toEqual([
      ['deadline:overdue', 'Earlier', ['Late', 'Late p4']],
      ['deadline:2026-10-30', expect.any(String), ['Parent', 'Child']],
      ['deadline:none', 'No deadline', ['Bare']],
      ['later', 'Later', ['Parked']],
    ])
    expect(g[1].rows[1]).toMatchObject({ depth: 1, parent: parent.id })
  })
})

describe('label page with display options', () => {
  it('sorts custom fields inside project groups using each project definition', () => {
    const projects = [
      { id: 'p1', name: 'One', color: '#000', position: 1, archived: false, parent_id: null, created_at: 0, deleted_at: null, _clock: {} },
      { id: 'p2', name: 'Two', color: '#000', position: 2, archived: false, parent_id: null, created_at: 0, deleted_at: null, _clock: {} },
    ] as Project[]
    const fields: FieldDef[] = [
      { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', name: 'Score', project_id: 'p1', type: 'number', options: '', position: 0, created_at: 0, deleted_at: null, _clock: {} },
      { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', name: 'score', project_id: 'p2', type: 'number', options: '', position: 0, created_at: 0, deleted_at: null, _clock: {} },
    ]
    const tasks = [
      task({ id: 'one-high', title: 'High one', project_id: 'p1', fields: { 'dddddddd-dddd-4ddd-8ddd-dddddddddddd': 9 } }),
      task({ id: 'one-low', title: 'Low one', project_id: 'p1', fields: { 'dddddddd-dddd-4ddd-8ddd-dddddddddddd': 2 } }),
      task({ id: 'two-high', title: 'High two', project_id: 'p2', fields: { 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee': 8 } }),
      task({ id: 'two-low', title: 'Low two', project_id: 'p2', fields: { 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee': 1 } }),
    ]
    const base: GroupInput = {
      ...projectInput([]), view: 'label', tree: null, buckets: null, tasks, projects,
      projectMap: new Map(projects.map((p) => [p.id, p])), fields,
      display: { groupBy: 'project', sortBy: fieldSortBy('dddddddd-dddd-4ddd-8ddd-dddddddddddd'), sortDir: 'asc', rowLayout: 'line' },
    }
    expect(listGroups(base).map((group) => [group.key, titles(group)])).toEqual([
      ['p1', ['Low one', 'High one']], ['p2', ['Low two', 'High two']],
    ])
  })

  it('orders within project groups, or groups by priority instead', () => {
    const a = task({ title: 'Beta', project_id: null, priority: 1 })
    const b = task({ title: 'Alpha', project_id: null, priority: 3 })
    const base: GroupInput = { ...projectInput([]), view: 'label', tree: null, buckets: null, tasks: [a, b] }
    expect(listGroups({ ...base, display: { groupBy: 'project', sortBy: 'title', sortDir: 'asc', rowLayout: 'line' } }).map(titles)).toEqual([['Alpha', 'Beta']])
    const byPriority = listGroups({ ...base, display: { groupBy: 'priority', sortBy: 'position', sortDir: 'asc', rowLayout: 'line' } })
    expect(byPriority.map((g) => [g.heading, titles(g)])).toEqual([['Priority 1', ['Beta']], ['Priority 3', ['Alpha']]])
  })

  it('groups by deadline instead, each task once (group-by-deadline)', () => {
    const a = task({ title: 'Soon', project_id: null, deadline: '2026-10-15' })
    const b = task({ title: 'Free', project_id: null })
    const base: GroupInput = { ...projectInput([]), view: 'label', tree: null, buckets: null, tasks: [b, a] }
    const g = listGroups({ ...base, display: { groupBy: 'deadline', sortBy: 'position', sortDir: 'asc', rowLayout: 'line' } })
    expect(g.map((x) => [x.key, x.heading, titles(x)])).toEqual([['deadline:tomorrow', 'Tomorrow', ['Soon']], ['deadline:none', 'No deadline', ['Free']]])
  })

  it('lists its own manual order first, then the rest by position (view-manual-order)', () => {
    const a = task({ title: 'One', project_id: null })
    const b = task({ title: 'Two', project_id: null })
    const c = task({ title: 'Three', project_id: null })
    const base: GroupInput = { ...projectInput([]), view: 'label', tree: null, buckets: null, tasks: [a, b, c], manualOrder: new Map([[c.id, 0]]) }
    const manual = { groupBy: 'project', sortBy: 'position', sortDir: 'asc', rowLayout: 'line' } as const
    expect(listGroups({ ...base, display: manual }).map(titles)).toEqual([['Three', 'One', 'Two']])
    expect(listGroups({ ...base, display: { ...manual, sortDir: 'desc' } }).map(titles)).toEqual([['Two', 'One', 'Three']])
    expect(listGroups({ ...base, display: { ...manual, groupBy: 'none' } }).map(titles)).toEqual([['Three', 'One', 'Two']])
  })
})

// Today, Upcoming and the Inbox (OpenSpec change builtin-view-options): stored per view in user_prefs.
describe('built-in view options (builtin-view-options)', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('reads every default, and a missing, unknown or not-offered value as the default, writing nothing', async () => {
    expect(listDisplayOf('today', null)).toEqual({ groupBy: 'day', sortBy: 'due', sortDir: 'asc', rowLayout: 'line', subtasks: false, showCompleted: true, hidden: [] })
    expect(listDisplayOf('upcoming', undefined, 'detailed')).toEqual({ groupBy: 'none', sortBy: 'due', sortDir: 'asc', rowLayout: 'detailed', subtasks: false, laterInFull: false, showCompleted: true, hidden: [] })
    expect(listDisplayOf('inbox', {})).toEqual({ groupBy: 'section', sortBy: 'position', sortDir: 'asc', rowLayout: 'line', showCompleted: true, hidden: [], undatedFirst: false })
    // A project's grouping on Today, a newer client's value, a custom field in the Inbox.
    expect(listDisplayOf('today', { today_group_by: 'section', today_sort_by: 'urgency', today_sort_dir: 'sideways', today_subtasks: 'tree' }))
      .toEqual({ groupBy: 'day', sortBy: 'due', sortDir: 'asc', rowLayout: 'line', subtasks: false, showCompleted: true, hidden: [] })
    // The day order (day-manual-order D1): Manual order under every grouping of Today, and in Upcoming.
    expect(listDisplayOf('today', { today_group_by: 'section', today_sort_by: 'position' }).sortBy).toBe('position')
    expect(listDisplayOf('upcoming', { upcoming_sort_by: 'position' }).sortBy).toBe('position')
    expect(listDisplayOf('upcoming', { upcoming_sort_by: 'someday-order' }).sortBy).toBe('due')
    expect(listDisplayOf('upcoming', { upcoming_group_by: 'priority' }).groupBy).toBe('none')
    expect(listDisplayOf('inbox', { inbox_group_by: 'project', inbox_sort_by: fieldSortBy('cccccccc-cccc-4ccc-8ccc-cccccccccccc') }))
      .toMatchObject({ groupBy: 'section', sortBy: 'position' })
    // Each view reads its own fields.
    const row = { today_group_by: 'project', today_sort_by: 'title', today_sort_dir: 'desc', today_row_layout: 'detailed', today_subtasks: 'nested', inbox_group_by: 'label', upcoming_sort_by: 'priority' }
    expect(listDisplayOf('today', row)).toEqual({ groupBy: 'project', sortBy: 'title', sortDir: 'desc', rowLayout: 'detailed', subtasks: true, showCompleted: true, hidden: [] })
    expect(listDisplayOf('inbox', row)).toMatchObject({ groupBy: 'label', sortBy: 'position' })
    expect(listDisplayOf('upcoming', row)).toMatchObject({ sortBy: 'priority', subtasks: false })
    expect(listDisplayOf('today', { today_sort_by: fieldSortBy('cccccccc-cccc-4ccc-8ccc-cccccccccccc') }).sortBy).toBe(fieldSortBy('cccccccc-cccc-4ccc-8ccc-cccccccccccc'))
    // Reset is offered only while something differs, the row layout from the account's included.
    expect(isDefaultDisplay('today', listDisplayOf('today', null, 'detailed'), 'detailed')).toBe(true)
    expect(isDefaultDisplay('today', listDisplayOf('today', { today_row_layout: 'line' }, 'detailed'), 'detailed')).toBe(false)
    expect(isDefaultDisplay('upcoming', listDisplayOf('upcoming', { upcoming_subtasks: 'nested' }), 'line')).toBe(false)
    expect(isDefaultDisplay('inbox', listDisplayOf('inbox', { inbox_sort_dir: 'desc' }), 'line')).toBe(false)
    expect(await db.outbox.count()).toBe(0)
  })

  it('writes the changed fields of a view to user_prefs "me", one op each', async () => {
    await setListDisplay({ kind: 'today' }, { groupBy: 'project', subtasks: true })
    await setListDisplay({ kind: 'inbox' }, { sortBy: 'priority' })
    expect(await db.userPrefs.get('me')).toMatchObject({ today_group_by: 'project', today_subtasks: 'nested', inbox_sort_by: 'priority' })
    const ops = await db.outbox.toArray()
    expect(ops.map((o) => `${o.entity}.${o.entityId}.${o.field}`).sort()).toEqual(['user_prefs.me.inbox_sort_by', 'user_prefs.me.today_group_by', 'user_prefs.me.today_subtasks'])
    // Nest subtasks off is stored as empty, and the Inbox has no such option to write.
    await setListDisplay({ kind: 'today' }, { subtasks: false })
    await setListDisplay({ kind: 'inbox' }, { subtasks: true })
    expect(await db.userPrefs.get('me')).toMatchObject({ today_subtasks: '' })
    expect((await db.userPrefs.get('me')) as unknown as Record<string, unknown>).not.toHaveProperty('inbox_subtasks')
  })

  it('keeps Priority details on by default and resets only the chosen list', async () => {
    await setListDisplay({ kind: 'today' }, { hidden: ['priority_details'], rowLayout: 'detailed' })
    const prefs = await db.userPrefs.get('me')
    expect(listDisplayOf('today', prefs)).toMatchObject({ hidden: ['priority_details'], rowLayout: 'detailed' })
    expect(listDisplayOf('upcoming', prefs).hidden).toEqual([])
    await resetListDisplay({ kind: 'today' })
    expect(listDisplayOf('today', await db.userPrefs.get('me')).hidden).toEqual([])
  })

  it('Reset writes "" to that view\'s non-empty fields only and leaves the other views alone', async () => {
    await setListDisplay({ kind: 'today' }, { groupBy: 'project', sortBy: 'priority', subtasks: true })
    await setListDisplay({ kind: 'inbox' }, { sortBy: 'priority' })
    await db.outbox.clear()
    await resetListDisplay({ kind: 'today' })
    const ops = await db.outbox.toArray()
    expect(ops.map((o) => [o.field, o.value]).sort()).toEqual([['today_group_by', ''], ['today_sort_by', ''], ['today_subtasks', '']])
    const row = await db.userPrefs.get('me')
    expect(listDisplayOf('today', row)).toEqual(defaultListDisplay('today'))
    expect(listDisplayOf('inbox', row).sortBy).toBe('priority')
    // Nothing to reset: nothing written.
    await db.outbox.clear()
    await resetListDisplay({ kind: 'upcoming' })
    expect(await db.outbox.count()).toBe(0)
  })

  it('offers the day order under every grouping of Today and in Upcoming, and clears it on Today\'s Reset (day-manual-order D1)', async () => {
    await mutate('user_prefs', 'me', { today_group_by: 'project', today_sort_by: 'position', today_manual_order: ['task'] })
    expect(listDisplayOf('today', await db.userPrefs.get('me')).sortBy).toBe('position')
    await setListDisplay({ kind: 'today' }, { groupBy: 'priority' })
    expect(listDisplayOf('today', await db.userPrefs.get('me')).sortBy).toBe('position')
    expect(listSortOptions('today')).toContain('position')
    expect(listSortOptions('upcoming')).toContain('position')
    // Upcoming's Reset leaves the shared list to Today's.
    await setListDisplay({ kind: 'upcoming' }, { sortBy: 'position' })
    await resetListDisplay({ kind: 'upcoming' })
    expect((await db.userPrefs.get('me'))?.today_manual_order).toEqual(['task'])
    await resetListDisplay({ kind: 'today' })
    expect((await db.userPrefs.get('me'))?.today_manual_order).toEqual([])
  })

  it('Completed tasks: shown unless hidden on every page, one field each, cleared by Reset (completed-everywhere)', async () => {
    const fields = { today: 'today_done', upcoming: 'upcoming_done', inbox: 'inbox_done', anytime: 'anytime_done', someday: 'someday_done', assigned: 'assigned_done', place: 'place_done' } as const
    for (const kind of Object.keys(fields) as (keyof typeof fields)[]) {
      expect(listDisplayOf(kind, null).showCompleted, kind).toBe(true)
      expect(listDisplayOf(kind, { [fields[kind]]: 'later' }).showCompleted, kind).toBe(true)
      const hidden = listDisplayOf(kind, { [fields[kind]]: 'hidden' })
      expect(hidden.showCompleted, kind).toBe(false)
      expect(isDefaultDisplay(kind, hidden, 'line'), kind).toBe(false)
      expect(isDefaultDisplay(kind, listDisplayOf(kind, {}), 'line'), kind).toBe(true)
      await db.outbox.clear()
      await setListDisplay({ kind }, { showCompleted: false })
      expect((await db.outbox.toArray()).map((o) => [o.field, o.value])).toEqual([[fields[kind], 'hidden']])
      await db.outbox.clear()
      await resetListDisplay({ kind })
      expect((await db.outbox.toArray()).map((o) => [o.field, o.value])).toEqual([[fields[kind], '']])
    }
    expect(listDisplayOf('label', { completed: 'hidden' }).showCompleted).toBe(false)
    expect(listDisplayOf('label', {})).not.toHaveProperty('completedInPlace')
    expect(listDisplayOf('project', { completed: 'hidden', completed_in_place: 'on' })).toMatchObject({ showCompleted: false, completedInPlace: true })
  })

  it('offers only Nest subtasks on Anytime, Someday and Assigned to me, stored per view in user_prefs and reset (nest-subtasks-more-views)', async () => {
    // Their fixed project grouping and order stay; a missing or unknown value reads flat.
    expect(listDisplayOf('anytime', null)).toEqual({ ...defaultListDisplay('anytime'), subtasks: false })
    expect(listDisplayOf('anytime', {})).toMatchObject({ groupBy: 'project', sortBy: 'position', subtasks: false })
    expect(listDisplayOf('someday', { someday_subtasks: 'tree' })).toMatchObject({ groupBy: 'project', sortBy: 'position', subtasks: false })
    expect(listDisplayOf('assigned', { assigned_subtasks: 'nested' }, 'detailed')).toMatchObject({ groupBy: 'project', sortBy: 'due', rowLayout: 'detailed', subtasks: true })
    expect(listDisplayOf('anytime', { anytime_subtasks: 'nested' }).subtasks).toBe(true)
    // Each field is its own view's: another view's or an unoffered value does nothing.
    expect(listDisplayOf('someday', { anytime_subtasks: 'nested' }).subtasks).toBe(false)
    expect(listDisplayOf('assigned', { assigned_row_layout: 'detailed', assigned_sort_by: 'title' }, 'line')).toMatchObject({ rowLayout: 'line', sortBy: 'due' })
    // Reset is offered only while Nest subtasks is on; the other views' choices do not count.
    expect(isDefaultDisplay('anytime', listDisplayOf('anytime', {}), 'detailed')).toBe(true)
    expect(isDefaultDisplay('anytime', listDisplayOf('anytime', { anytime_subtasks: 'nested' }), 'detailed')).toBe(false)
    expect(isDefaultDisplay('someday', listDisplayOf('someday', { someday_subtasks: 'nested' }))).toBe(false)
    expect(isDefaultDisplay('assigned', listDisplayOf('assigned', { assigned_subtasks: 'nested' }))).toBe(false)

    await setListDisplay({ kind: 'anytime' }, { subtasks: true })
    await setListDisplay({ kind: 'someday' }, { subtasks: false })
    await setListDisplay({ kind: 'assigned' }, { subtasks: true })
    // Ordering and grouping are not offered: nothing is written for them.
    await setListDisplay({ kind: 'assigned' }, { sortBy: 'title', groupBy: 'priority' })
    expect(await db.userPrefs.get('me')).toMatchObject({ anytime_subtasks: 'nested', someday_subtasks: '', assigned_subtasks: 'nested' })
    expect(await db.outbox.toArray()).toHaveLength(3)
    expect((await db.outbox.toArray()).map((o) => o.field).sort()).toEqual(['anytime_subtasks', 'assigned_subtasks', 'someday_subtasks'])
    expect(listDisplayOf('anytime', await db.userPrefs.get('me')).subtasks).toBe(true)
    expect(listDisplayOf('someday', await db.userPrefs.get('me')).subtasks).toBe(false)

    await db.outbox.clear()
    await resetListDisplay({ kind: 'assigned' })
    expect((await db.outbox.toArray()).map((o) => [o.field, o.value])).toEqual([['assigned_subtasks', '']])
    expect(listDisplayOf('assigned', await db.userPrefs.get('me')).subtasks).toBe(false)
    expect(listDisplayOf('anytime', await db.userPrefs.get('me')).subtasks).toBe(true)
    await db.outbox.clear()
    await resetListDisplay({ kind: 'someday' })
    expect(await db.outbox.count()).toBe(0)
  })

  it('two devices, two fields: a grouping on one and an order on the other both survive', async () => {
    const ops = (rows: Op[]) => rows.map((row) => { const { local: _l, ...o } = row as Op & { local?: unknown }; return o as Op })
    useDatabase(`laptop-${Date.now()}`); resetDeviceId(); await getDeviceId()
    await setListDisplay({ kind: 'inbox' }, { groupBy: 'label' })
    const fromLaptop = ops(await db.outbox.toArray())
    useDatabase(`phone-${Date.now()}`); resetDeviceId(); await getDeviceId()
    await setListDisplay({ kind: 'inbox' }, { sortBy: 'title' })
    const fromPhone = ops(await db.outbox.toArray())
    await applyOps(fromLaptop)
    expect(listDisplayOf('inbox', await db.userPrefs.get('me'))).toMatchObject({ groupBy: 'label', sortBy: 'title' })
    useDatabase(`laptop2-${Date.now()}`); resetDeviceId(); await getDeviceId()
    await applyOps(fromLaptop); await applyOps(fromPhone)
    expect(listDisplayOf('inbox', await db.userPrefs.get('me'))).toMatchObject({ groupBy: 'label', sortBy: 'title' })
  })
})

describe('Empty sections (hide-empty-sections)', () => {
  it('reads only "hidden" as Hide, and is offered on a project only', () => {
    expect(listDisplayOf('project', { empty_sections: 'hidden' }).hideEmptySections).toBe(true)
    for (const v of ['', 'shown', 'later', 3, null]) expect(listDisplayOf('project', { empty_sections: v }).hideEmptySections).toBe(false)
    expect('hideEmptySections' in listDisplayOf('label', { empty_sections: 'hidden' })).toBe(false)
    expect('hideEmptySections' in listDisplayOf('inbox', { empty_sections: 'hidden' })).toBe(false)
  })
})

// Group by Project on a project's List only while it includes its sub-projects, or while chosen (GitHub issue #4064).
describe('offeredGroups', () => {
  it('offers Project on a project page only with sub-projects included or while chosen', async () => {
    const { offeredGroups } = await import('./listDisplay')
    expect(offeredGroups('project', { groupBy: 'section', subProjects: false })).not.toContain('project')
    expect(offeredGroups('project', { groupBy: 'section', subProjects: true })).toContain('project')
    expect(offeredGroups('project', { groupBy: 'project', subProjects: false })).toContain('project')
    expect(offeredGroups('label', { groupBy: 'project' })).toContain('project')
  })
})
