// The task list's rows and groups as pure functions (OpenSpec change
// web-component-structure): what TaskListView renders, tested without a DOM.
import { describe, expect, it } from 'vitest'
import { currentDateTime } from './dates'
import { isDeferred } from './views'
import { buildProjectTree } from './projects'
import { BLOCKED_OPEN_KEY, DONE_OPEN_KEY, hideEmptySections, inlineOpenKey, subProjectsFoldedKey, type SubProjectList, WAITING_OPEN_KEY, EARLIER_KEY, EARLIER_OPEN_KEY, earlierCollapsed, boardColumns, completedBySection, flatRow, latestOccurrences, patchCompletedBySection, withCompletedInPlace, keepGroups, laterOpenKey, listGroups, patchViewTasks, sectionBuckets, sectionOfRows, siblingPositions, splitLater, completedForView, tasksForView, type GroupInput, type ListGroup } from './listGroups'
import { defaultListDisplay, listDisplayOf, type ListDisplay } from './listDisplay'
import { setPriorityNames } from './priority'
import { buildTaskTree } from './subtasks'
import type { Label, Project, Section, Task } from './types'

const TODAY = '2026-10-14'
let n = 0
function task(over: Partial<Task> = {}): Task {
  n++
  return {
    id: over.id ?? `t${n}`, title: over.title ?? `Task ${n}`, notes: '', project_id: null, section_id: null, parent_id: null, position: n,
    priority: 4, due: null, deadline: null, start: null, labels: [], completed_at: null, deleted_at: null, created_at: n, updated_at: n,
    assignee_id: null, ...over,
  } as Task
}
const project = (id: string, position: number, over: Partial<Project> = {}) => ({ id, name: id.toUpperCase(), position, archived: false, deleted_at: null, ...over }) as Project
const section = (id: string, projectId: string, position: number) => ({ id, project_id: projectId, name: id, position, deleted_at: null }) as Section

function input(over: Partial<GroupInput>): GroupInput {
  return {
    view: 'inbox', tasks: [], laterTasks: [], tree: null, today: TODAY, resolved: currentDateTime(), collapsed: new Set(), blocked: new Set(),
    taskMap: new Map(), projects: [], projectMap: new Map(), board: false, columns: [], buckets: null, sectionCount: 0, collapsedSections: [], logbook: null,
    ...over,
  }
}
const titles = (g: { rows: { task: Task }[] }) => g.rows.map((r) => r.task.title)

describe('tasksForView', () => {
  it('keeps archived projects out of cross-project views but shows the project itself', () => {
    const archived = project('a', 1, { archived: true })
    const inArchived = task({ title: 'Archived', project_id: 'a', labels: ['l1'] })
    const inbox = task({ title: 'Inbox', labels: ['l1'] })
    const all = [inArchived, inbox]
    expect(tasksForView({ view: 'label', id: 'l1' }, all, [archived], TODAY).map((t) => t.title)).toEqual(['Inbox'])
    expect(tasksForView({ view: 'project', id: 'a' }, all, [archived], TODAY).map((t) => t.title)).toEqual(['Archived'])
    expect(tasksForView({ view: 'inbox' }, all, [archived], TODAY).map((t) => t.title)).toEqual(['Inbox'])
  })

  it('Completed is newest first and leaves out skipped habit occurrences; Assigned needs a user', () => {
    const older = task({ title: 'Older', completed_at: 1 })
    const newer = task({ title: 'Newer', completed_at: 2 })
    const skipped = task({ title: 'Skipped', completed_at: 3, skipped: true, series_id: 'habit' })
    // A task closed as Won't do is listed (wont-do D1); a skipped occurrence record is not.
    const wontDo = task({ title: "Won't do", completed_at: 4, skipped: true })
    const mine = task({ title: 'Mine', assignee_id: 'u1' })
    expect(tasksForView({ view: 'completed' }, [older, skipped, newer, wontDo], [], TODAY).map((t) => t.title)).toEqual(["Won't do", 'Newer', 'Older'])
    expect(tasksForView({ view: 'assigned' }, [mine], [], TODAY, 'u1').map((t) => t.title)).toEqual(['Mine'])
    expect(tasksForView({ view: 'assigned' }, [mine], [], TODAY)).toEqual([])
  })

  // Issue 1938 (personal-views-assignee): one rule for every personal view.
  it('Today, Upcoming, Someday and Anytime leave out tasks assigned to someone else; the project and Assigned to me do not change', () => {
    const shared = project('p', 1)
    const kinds = { today: { due: { date: TODAY } }, upcoming: { due: { date: '2026-10-15' } }, someday: { start: 'someday' }, anytime: {} } as const
    const all = Object.entries(kinds).flatMap(([kind, over]) => [
      task({ title: `${kind} theirs`, project_id: 'p', assignee_id: 'other', ...over }),
      task({ title: `${kind} mine`, project_id: 'p', assignee_id: 'me', ...over }),
      task({ title: `${kind} anyone`, project_id: 'p', ...over }),
    ])
    for (const view of Object.keys(kinds) as (keyof typeof kinds)[]) {
      expect(tasksForView({ view }, all, [shared], TODAY, 'me').map((t) => t.title).sort(), view).toEqual([`${view} anyone`, `${view} mine`])
    }
    expect(tasksForView({ view: 'upcoming' }, all, [shared], TODAY, 'me', true).map((t) => t.title).sort()).toEqual(['today anyone', 'today mine', 'upcoming anyone', 'upcoming mine'])
    expect(tasksForView({ view: 'project', id: 'p' }, all, [shared], TODAY, 'me')).toHaveLength(all.length)
    expect(tasksForView({ view: 'assigned' }, all, [shared], TODAY, 'me').map((t) => t.title).sort()).toEqual(['anytime mine', 'someday mine', 'today mine', 'upcoming mine'])
  })

  it('a task reassigned to someone else leaves the personal views at once, and comes back when it is given back', () => {
    const shared = project('p', 1)
    const mine = task({ title: 'Mine', project_id: 'p', assignee_id: 'me', due: { date: TODAY } })
    const ctx = { parentOf: () => undefined, hasChildren: () => false, taskOf: () => undefined, blocked: () => false, blocksAParent: () => false }
    for (const view of ['today', 'anytime'] as const) {
      const row = view === 'anytime' ? { ...mine, due: null } : mine
      const away = { ...row, assignee_id: 'other' }
      const before = tasksForView({ view }, [row], [shared], TODAY, 'me')
      expect(before.map((t) => t.title), view).toEqual(['Mine'])
      const gone = patchViewTasks(before, [{ id: row.id, before: row, after: away }], { view }, [shared], TODAY, ctx, 'me')
      expect(gone, view).toEqual([])
      expect(patchViewTasks(gone!, [{ id: row.id, before: away, after: row }], { view }, [shared], TODAY, ctx, 'me')?.map((t) => t.title), view).toEqual(['Mine'])
    }
  })

  // anytime-follows-dated-parent: a subtask is out of Anytime while a task above it is planned or blocked.
  it('Anytime leaves out the subtasks of a parent that is planned in any way or blocked', () => {
    const blocker = task({ title: 'Blocker', due: { date: TODAY } })
    const parents = {
      someday: task({ title: 'Someday', start: 'someday' }),
      deferred: task({ title: 'Deferred', start: '2026-10-20' }),
      ahead: task({ title: 'Ahead', sector: '2026-11' }),
      current: task({ title: 'Current', sector: '2026-10' }),
      started: task({ title: 'Started', start: TODAY }),
      due: task({ title: 'Due', due: { date: '2026-10-20' } }),
      deadline: task({ title: 'Deadline', deadline: '2026-10-31' }),
      blocked: task({ title: 'Blocked', blocked_by: [blocker.id] }),
      free: task({ title: 'Free' }),
    }
    const subs = Object.values(parents).map((p) => task({ title: `${p.title} sub`, parent_id: p.id }))
    const grand = task({ title: 'Grand sub', parent_id: subs[0].id })
    const titles = tasksForView({ view: 'anytime' }, [blocker, ...Object.values(parents), ...subs, grand], [], TODAY).map((t) => t.title).sort()
    expect(titles).toEqual(['Blocked', 'Free', 'Free sub'])
  })

  // keep-project-out-of-anytime: a project kept out takes its sub-projects with it, open and completed.
  it('Anytime leaves out the tasks of a project kept out and of its sub-projects; the project keeps them', () => {
    const projects = [{ ...project('shop', 1), out_of_anytime: true }, { ...project('bakery', 2), parent_id: 'shop' }, project('home', 3)]
    const milk = task({ title: 'Milk', project_id: 'shop' })
    const all = [milk, task({ title: 'Bread', project_id: 'bakery' }), task({ title: 'Shelf', project_id: 'home' }), task({ title: 'Call' }), task({ title: 'Eggs', project_id: 'shop', completed_at: 5 }), task({ title: 'Paint', project_id: 'home', completed_at: 5 })]
    const before = tasksForView({ view: 'anytime' }, all, projects, TODAY)
    expect(before.map((t) => t.title).sort()).toEqual(['Call', 'Shelf'])
    expect(completedForView(all, { view: 'anytime' }, projects, TODAY, undefined, false).map((t) => t.title)).toEqual(['Paint'])
    expect(tasksForView({ view: 'project', id: 'shop' }, all, projects, TODAY).map((t) => t.title)).toEqual(['Milk'])
    expect(tasksForView({ view: 'today' }, [{ ...milk, due: { date: TODAY } }], projects, TODAY).map((t) => t.title)).toEqual(['Milk'])
    // A new item of the project stays out without working the list out in full.
    const ctx = { parentOf: () => undefined, hasChildren: () => false, taskOf: () => undefined, blocked: () => false, blocksAParent: () => false }
    const eggs = task({ title: 'More eggs', project_id: 'bakery' })
    expect(patchViewTasks(before, [{ id: eggs.id, before: undefined, after: eggs }], { view: 'anytime' }, projects, TODAY, ctx)?.map((t) => t.title).sort()).toEqual(['Call', 'Shelf'])
  })

  it('Anytime follows a parent change in full, and a blocker of a parent too', () => {
    const blocker = task({ title: 'Blocker', due: { date: TODAY } })
    const parent = task({ title: 'Parent', blocked_by: [blocker.id] })
    const sub = task({ title: 'Sub', parent_id: parent.id })
    const leaf = task({ title: 'Leaf' })
    const all = [blocker, parent, sub, leaf]
    const byId = new Map(all.map((t) => [t.id, t]))
    const ctx = { parentOf: () => undefined, hasChildren: (id: string) => id === parent.id, taskOf: (id: string) => byId.get(id),
      blocked: (id: string) => id === parent.id, blocksAParent: (id: string) => id === blocker.id }
    const before = tasksForView({ view: 'anytime' }, all, [], TODAY)
    expect(before.map((t) => t.title).sort()).toEqual(['Leaf', 'Parent'])
    expect(patchViewTasks(before, [{ id: parent.id, before: parent, after: { ...parent, start: 'someday' } }], { view: 'anytime' }, [], TODAY, ctx)).toBeNull()
    expect(patchViewTasks(before, [{ id: blocker.id, before: blocker, after: { ...blocker, completed_at: 1 } }], { view: 'anytime' }, [], TODAY, ctx)).toBeNull()
    const moved = { ...leaf, parent_id: parent.id }
    expect(patchViewTasks(before, [{ id: leaf.id, before: leaf, after: moved }], { view: 'anytime' }, [], TODAY, ctx)?.map((t) => t.title)).toEqual(['Parent'])
  })

  // Issue 1979 (others-tasks-toggle D2): Show tasks assigned to others.
  it('while shown, the personal views list tasks assigned to someone else too; own, unassigned and Assigned to me do not change', () => {
    const shared = project('p', 1)
    const kinds = { today: { due: { date: TODAY } }, upcoming: { due: { date: '2026-10-15' } }, someday: { start: 'someday' }, anytime: {} } as const
    const all = Object.entries(kinds).flatMap(([kind, over]) => [
      task({ title: `${kind} theirs`, project_id: 'p', assignee_id: 'other', ...over }),
      task({ title: `${kind} mine`, project_id: 'p', assignee_id: 'me', ...over }),
      task({ title: `${kind} anyone`, project_id: 'p', ...over }),
    ])
    for (const view of Object.keys(kinds) as (keyof typeof kinds)[]) {
      expect(tasksForView({ view }, all, [shared], TODAY, 'me', false, true).map((t) => t.title).sort(), view).toEqual([`${view} anyone`, `${view} mine`, `${view} theirs`])
      expect(tasksForView({ view }, all, [shared], TODAY, 'me', false, false).map((t) => t.title).sort(), view).toEqual([`${view} anyone`, `${view} mine`])
    }
    expect(tasksForView({ view: 'upcoming' }, all, [shared], TODAY, 'me', true, true).map((t) => t.title).sort())
      .toEqual(['today anyone', 'today mine', 'today theirs', 'upcoming anyone', 'upcoming mine', 'upcoming theirs'])
    expect(tasksForView({ view: 'assigned' }, all, [shared], TODAY, 'me', false, true).map((t) => t.title).sort()).toEqual(['anytime mine', 'someday mine', 'today mine', 'upcoming mine'])
  })

  it('while shown, a task reassigned to someone else stays in the personal views', () => {
    const shared = project('p', 1)
    const mine = task({ title: 'Mine', project_id: 'p', assignee_id: 'me', due: { date: TODAY } })
    const away = { ...mine, assignee_id: 'other' }
    const ctx = { parentOf: () => undefined, hasChildren: () => false, taskOf: () => undefined, blocked: () => false, blocksAParent: () => false }
    const before = tasksForView({ view: 'today' }, [mine], [shared], TODAY, 'me', false, true)
    expect(patchViewTasks(before, [{ id: mine.id, before: mine, after: away }], { view: 'today' }, [shared], TODAY, ctx, 'me', false, true)?.map((t) => t.title)).toEqual(['Mine'])
  })
})

describe('listGroups', () => {
  it('Today: Earlier, the day, This Evening, then a Blocked group that is folded until opened', () => {
    const late = task({ title: 'Late', due: { date: '2026-10-12' } })
    const day = task({ title: 'Day', due: { date: TODAY } })
    const eve = task({ title: 'Eve', due: { date: TODAY }, evening: true })
    const wait = task({ title: 'Wait', due: { date: TODAY } })
    const base = input({ view: 'today', tasks: [late, day, eve, wait], blocked: new Set([wait.id]) })
    const folded = listGroups(base)
    expect(folded.map((g) => g.key)).toEqual(['earlier', 'today', 'evening', 'blocked'])
    expect(folded[0].heading).toBe('Earlier')
    expect(folded.map(titles)).toEqual([['Late'], ['Day'], ['Eve'], []])
    expect(folded[3]).toMatchObject({ folded: true, count: 1 })
    const open = listGroups({ ...base, collapsed: new Set([BLOCKED_OPEN_KEY]) })
    expect(open[3]).toMatchObject({ folded: false, count: 1 })
    expect(titles(open[3])).toEqual(['Wait'])
  })

  it('Today also shows a saved view (today-also-shows): its group follows the focus, and its tasks leave the groups below', () => {
    const pinned = task({ title: 'Pinned' })
    const picked = task({ title: 'Picked', due: { date: TODAY } })
    const undated = task({ title: 'Undated' })
    const day = task({ title: 'Day', due: { date: TODAY } })
    const groups = listGroups(input({ view: 'today', tasks: [picked, day], focus: [pinned], picked: { name: 'Picked today', tasks: [pinned, undated, picked] } }))
    expect(groups.map((g) => [g.key, g.heading])).toEqual([['focus', 'Today’s focus'], ['picked', 'Picked today'], ['today', 'Today']])
    expect(groups.map(titles)).toEqual([['Pinned'], ['Undated', 'Picked'], ['Day']])
    // Upcoming’s Today portion leaves it out.
    expect(listGroups(input({ view: 'upcoming', tasks: [], upcomingToday: true, picked: { name: 'Picked today', tasks: [undated] } })).some((g) => g.key === 'picked')).toBe(false)
  })

  it('Today with day parts (day-parts D3): Today, Morning, Afternoon, This Evening; the time places a task without a part', () => {
    const untimed = task({ title: 'Untimed', due: { date: TODAY } })
    const habit = task({ title: 'Habit', due: { date: TODAY }, habit: true, recurrence: 'every day', day_part: 'morning' })
    const two = task({ title: 'Two', due: { date: TODAY, time: '14:00' } })
    const eve = task({ title: 'Eve', due: { date: TODAY }, evening: true })
    const late = task({ title: 'Twenty', due: { date: TODAY, time: '20:00' }, day_part: 'morning' })
    const night = task({ title: 'Night', due: { date: TODAY, time: '18:00' } })
    const tasks = [untimed, habit, two, eve, late, night]
    const on = listGroups(input({ view: 'today', tasks, dayParts: true }))
    expect(on.map((g) => [g.key, g.heading, g.dropPart])).toEqual([
      ['today', 'Today', 'none'], ['morning', 'Morning', 'morning'], ['afternoon', 'Afternoon', 'afternoon'], ['evening', 'This Evening', 'evening'],
    ])
    // Within a part, timed tasks by time, then the untimed ones (day-manual-order D4).
    expect(on.map(titles)).toEqual([['Untimed'], ['Twenty', 'Habit'], ['Two'], ['Night', 'Eve']])
    expect(on[1].rows[0].implied).toEqual({ date: TODAY, part: 'morning' })
    // Off: exactly as before, the 14:00 task back in the day group, nothing to drop on.
    const off = listGroups(input({ view: 'today', tasks }))
    expect(off.map((g) => g.key)).toEqual(['today', 'evening'])
    expect(off.map(titles)).toEqual([['Untimed', 'Habit', 'Two', 'Twenty', 'Night'], ['Eve']])
    // Their headings take drops with day parts off too (#3487): a late task dropped there is planned for today.
    expect(off.map((g) => g.dropPart)).toEqual(['none', 'evening'])
  })

  it('Today with a limit (today-closed-list D1): waiting tasks leave the day groups for a folded group after Blocked, in fill order', () => {
    const a = task({ title: 'A', due: { date: TODAY } })
    const b = task({ title: 'B', due: { date: TODAY }, day_part: 'morning' })
    const f = task({ title: 'F', due: { date: TODAY }, day_part: 'morning' })
    const g = task({ title: 'G', due: { date: TODAY } })
    const wait = task({ title: 'Wait', due: { date: TODAY } })
    const base = input({ view: 'today', tasks: [a, b, f, g, wait], blocked: new Set([wait.id]), closedList: { limit: 2, waiting: [g, f] } })
    const folded = listGroups(base)
    expect(folded.map((x) => x.key)).toEqual(['today', 'blocked', 'waiting'])
    expect(folded.map(titles)).toEqual([['A', 'B'], [], []])
    expect(folded[2]).toMatchObject({ heading: 'Waiting for a slot', folded: true, count: 2, openKey: WAITING_OPEN_KEY })
    const open = listGroups({ ...base, collapsed: new Set([WAITING_OPEN_KEY]) })
    expect(titles(open[2])).toEqual(['G', 'F'])
    expect(open[2].hint).toBe('Today holds 2. The next one comes in when you finish one.')
    // With day parts on the slots keep their parts; the waiting ones still wait.
    const parts = listGroups({ ...base, dayParts: true })
    expect(parts.map((x) => x.key)).toEqual(['today', 'morning', 'blocked', 'waiting'])
    expect(parts.map(titles)).toEqual([['A'], ['B'], [], []])
  })

  it('folded Waiting keeps the tasks with a time today in sight, soonest first (today-waiting-time-sensitive D2)', () => {
    const a = task({ title: 'A', due: { date: TODAY } })
    const form = task({ title: 'Send the form', due: { date: TODAY, time: '16:00' } })
    const plain = task({ title: 'Plain', due: { date: TODAY } })
    const taxes = task({ title: 'File the taxes', deadline: TODAY })
    const resolved = { ...currentDateTime(), time: '12h' as const }
    const base = input({ view: 'today', tasks: [a, form, plain, taxes], resolved, closedList: { limit: 1, waiting: [form, plain, taxes] } })
    const folded = listGroups(base).find((x) => x.key === 'waiting')!
    expect(folded.soon!.map((s) => [s.task.title, s.time])).toEqual([['Send the form', '16:00'], ['File the taxes', null]])
    expect(folded.detail).toBe('next: Send the form, 4:00 PM')
    // Opened, the group is as before.
    const open = listGroups({ ...base, collapsed: new Set([WAITING_OPEN_KEY]) }).find((x) => x.key === 'waiting')!
    expect(open.soon).toBeUndefined()
    expect(titles(open)).toEqual(['Send the form', 'Plain', 'File the taxes'])
    // Only a deadline: named as such.
    const deadline = listGroups(input({ view: 'today', tasks: [a, taxes], closedList: { limit: 1, waiting: [taxes] } })).find((x) => x.key === 'waiting')!
    expect(deadline.detail).toBe('next: File the taxes, deadline today')
    // Upcoming's Start with Today draws the same folded group (upcoming-start-with-today D2).
    const tomorrow = task({ title: 'Tomorrow', due: { date: '2026-10-15' } })
    const upcoming = listGroups({ ...base, view: 'upcoming', tasks: [a, form, plain, taxes, tomorrow], upcomingToday: true }).find((x) => x.key === 'waiting')!
    expect(upcoming.soon!.map((s) => s.task.title)).toEqual(['Send the form', 'File the taxes'])
    expect(upcoming.detail).toBe('next: Send the form, 4:00 PM')
    // No time today: a plain heading.
    expect(listGroups(input({ view: 'today', tasks: [a, plain], closedList: { limit: 1, waiting: [plain] } })).find((x) => x.key === 'waiting')!.detail).toBeUndefined()
  })

  it('a time that has passed is marked and never named next (today-waiting-time-passed D2)', () => {
    const a = task({ title: 'A', due: { date: TODAY } })
    const call = task({ title: 'Call the school', due: { date: TODAY, time: '09:00' } })
    const form = task({ title: 'Send the form', due: { date: TODAY, time: '16:00' } })
    const taxes = task({ title: 'File the taxes', deadline: TODAY })
    const resolved = { ...currentDateTime(), time: '12h' as const }
    const waiting = (list: Task[], now: string) => listGroups(input({ view: 'today', tasks: [a, ...list], resolved, closedList: { limit: 1, waiting: list, now } })).find((x) => x.key === 'waiting')!
    const some = waiting([form, call, taxes], '12:00')
    expect(some.soon!.map((s) => [s.task.title, s.passed])).toEqual([['Call the school', true], ['Send the form', false], ['File the taxes', false]])
    expect(some.detail).toBe('next: Send the form, 4:00 PM')
    // Only a deadline left to come: it is next.
    expect(waiting([call, taxes], '12:00').detail).toBe('next: File the taxes, deadline today')
    // Every time passed: one by name, more by count.
    expect(waiting([call], '12:00').detail).toBe('time passed: Call the school, 9:00 AM')
    expect(waiting([form, call], '16:01').detail).toBe('2 past their time')
    // At the minute itself the time has not passed yet.
    expect(waiting([form], '16:00').detail).toBe('next: Send the form, 4:00 PM')
  })

  it('Today ends with a folded Done today group, newest first (today-closed-list D6)', () => {
    const open = task({ title: 'Open', due: { date: TODAY } })
    const done1 = task({ title: 'Done 1', completed_at: 5 })
    const done2 = task({ title: 'Done 2', completed_at: 9 })
    const base = input({ view: 'today', tasks: [open], doneToday: [done2, done1] })
    const folded = listGroups(base)
    expect(folded.map((x) => x.key)).toEqual(['today', 'done'])
    expect(folded[1]).toMatchObject({ heading: 'Done today', folded: true, count: 2, openKey: DONE_OPEN_KEY, rows: [] })
    expect(titles(listGroups({ ...base, collapsed: new Set([DONE_OPEN_KEY]) })[1])).toEqual(['Done 2', 'Done 1'])
    // Hidden: no group; an empty group still shows its zero count.
    expect(listGroups({ ...base, doneToday: undefined }).map((x) => x.key)).toEqual(['today'])
    expect(listGroups({ ...base, doneToday: [] })[1]).toMatchObject({ key: 'done', count: 0 })
  })

  it('Today with day parts and only one part has no Today heading', () => {
    const g = listGroups(input({ view: 'today', tasks: [task({ due: { date: TODAY }, day_part: 'afternoon' })], dayParts: true }))
    expect(g.map((x) => [x.key, x.heading])).toEqual([['afternoon', 'Afternoon']])
  })

  it('a today without overdue or evening tasks has no heading', () => {
    const g = listGroups(input({ view: 'today', tasks: [task({ due: { date: TODAY } })] }))
    expect(g).toHaveLength(1)
    expect(g[0].heading).toBeNull()
  })

  it('label views group by project: Inbox first, then projects in sidebar order', () => {
    const b = project('b', 2), a = project('a', 1)
    const inB = task({ title: 'In B', project_id: 'b' })
    const inA = task({ title: 'In A', project_id: 'a' })
    const inbox = task({ title: 'In Inbox' })
    const g = listGroups(input({ view: 'label', tasks: [inB, inA, inbox], projects: [b, a], projectMap: new Map([[a.id, a], [b.id, b]]) }))
    expect(g.map((x) => x.key)).toEqual(['inbox', 'a', 'b'])
    expect(g.map((x) => x.heading)).toEqual(['Inbox', 'A', 'B'])
  })

  it('a tree view flattens the tree, skips collapsed children and puts Later last', () => {
    const parent = task({ title: 'Parent' })
    const child = task({ title: 'Child', parent_id: parent.id })
    const later = task({ title: 'Later', start: 'someday' })
    const tree = buildTaskTree([parent, child])
    const open = listGroups(input({ tree, laterTasks: [later] }))
    expect(open.map((g) => g.key)).toEqual(['all', 'later'])
    expect(titles(open[0])).toEqual(['Parent', 'Child'])
    expect(open[0].rows.map((r) => [r.depth, r.parent, r.hasChildren])).toEqual([[0, null, true], [1, parent.id, false]])
    const closed = listGroups(input({ tree, collapsed: new Set([parent.id]) }))
    expect(titles(closed[0])).toEqual(['Parent'])
    expect(closed[0].rows[0].collapsed).toBe(true)
  })

  // GitHub issue #755: a parent deferred to Later left its subtasks behind in its old group.
  it('a deferred parent takes its subtasks into Later, nested, with their own dates (subtasks-follow-later)', () => {
    const parent = task({ title: 'Paint fence', project_id: 'p', start: '2026-11-20' })
    const plain = task({ title: 'Buy paint', project_id: 'p', parent_id: parent.id })
    const dated = task({ title: 'Book sprayer', project_id: 'p', parent_id: parent.id, due: { date: TODAY } })
    const grandchild = task({ title: 'Compare prices', project_id: 'p', parent_id: plain.id })
    const other = task({ title: 'Water plants', project_id: 'p', due: { date: TODAY } })
    const all = [parent, plain, dated, grandchild, other]
    const { active, later } = splitLater(all, TODAY)
    expect(active.map((x) => x.title)).toEqual(['Water plants'])
    expect(later.map((x) => x.title)).toEqual(['Paint fence', 'Buy paint', 'Book sprayer', 'Compare prices'])
    const g = listGroups(input({ view: 'project', tasks: all, tree: buildTaskTree(active), laterTasks: later, taskMap: new Map(all.map((x) => [x.id, x])) }))
    expect(g.map((x) => x.key)).toEqual(['all', 'later'])
    expect(titles(g[0])).toEqual(['Water plants'])
    expect(g[1].rows.map((r) => [r.task.title, r.depth, r.parent, r.breadcrumb])).toEqual([
      ['Paint fence', 0, null, null], ['Buy paint', 1, parent.id, null], ['Compare prices', 2, plain.id, null], ['Book sprayer', 1, parent.id, null],
    ])
    // Folding the parent in Later hides its subtasks like anywhere else in the tree.
    const folded = listGroups(input({ view: 'project', tree: buildTaskTree(active), laterTasks: later, collapsed: new Set([parent.id]) }))
    expect(titles(folded[1])).toEqual(['Paint fence'])
  })

  // GitHub issue 1572 (spans-stay-in-sections): a span's first day places it in time, it does not hide it.
  it('A span in a section stays among its tasks before its first day; a start without a span still defers', () => {
    const call = task({ title: 'Call the hotel', project_id: 'p', section_id: 's' })
    const conference = task({ title: 'Conference', project_id: 'p', section_id: 's', start: '2026-11-24', span: true, due: { date: '2026-11-26' } })
    const agenda = task({ title: 'Agenda', project_id: 'p', parent_id: conference.id })
    const passport = task({ title: 'Renew passport', project_id: 'p', section_id: 's', start: '2026-11-24', due: { date: '2026-11-30' } })
    const flagOnly = task({ title: 'Not a span', project_id: 'p', start: '2026-11-24', span: true, due: { date: '2026-11-24' } })
    const someday = task({ title: 'Someday span', project_id: 'p', start: 'someday', span: true, due: { date: '2026-11-30' } })
    const { active, later } = splitLater([call, conference, agenda, passport, flagOnly, someday], TODAY)
    expect(active.map((x) => x.title)).toEqual(['Call the hotel', 'Conference', 'Agenda'])
    expect(later.map((x) => x.title)).toEqual(['Renew passport', 'Not a span', 'Someday span'])
    // Today, Anytime and the counts still wait for its first day.
    expect(isDeferred(conference, TODAY)).toBe(true)
  })

  it('a deferred or parked subtask of an active parent stays under it; grouping by date keeps the subtree together', () => {
    const parent = task({ title: 'Plan trip', project_id: 'p', due: { date: TODAY } })
    const deferred = task({ title: 'Renew passport', project_id: 'p', parent_id: parent.id, start: '2026-12-01' })
    const parked = task({ title: 'Upgrade seats', project_id: 'p', parent_id: parent.id, start: 'someday' })
    const { active, later } = splitLater([parent, deferred, parked], TODAY)
    expect(later).toEqual([])
    const display = { groupBy: 'due', sortBy: 'position', sortDir: 'asc', rowLayout: 'line' } as GroupInput['display']
    const g = listGroups(input({ view: 'project', tasks: active, tree: buildTaskTree(active), laterTasks: later, display }))
    const today = g.find((x) => x.rows.some((r) => r.task.id === parent.id))!
    expect(titles(today)).toEqual(['Plan trip', 'Renew passport', 'Upgrade seats'])
    expect(g.some((x) => x.key === 'later')).toBe(false)
  })

  it('a sectioned project lists "No section" first, then sections by position; a folded section keeps its count', () => {
    const s1 = section('s1', 'p', 1), s2 = section('s2', 'p', 2)
    const loose = task({ title: 'Loose', project_id: 'p' })
    const one = task({ title: 'One', project_id: 'p', section_id: 's1' })
    const two = task({ title: 'Two', project_id: 'p', section_id: 's2' })
    const tree = buildTaskTree([loose, one, two])
    const buckets = sectionBuckets('p', tree, [s2, s1])
    const g = listGroups(input({ view: 'project', tree, buckets, sectionCount: 2, collapsedSections: ['s2'] }))
    expect(g.map((x) => x.key)).toEqual(['section:', 'section:s1', 'section:s2'])
    expect(g.map(titles)).toEqual([['Loose'], ['One'], []])
    expect(g[2]).toMatchObject({ sectionCollapsed: true, count: 1 })
    expect(sectionOfRows(false, [], g)).toEqual(new Map([[loose.id, ''], [one.id, 's1']]))
  })

  it('deferred and parked tasks stay in their section under a folded Later, with their subtasks (later-in-section)', () => {
    const s1 = section('s1', 'p', 1)
    const s2 = section('s2', 'p', 2)
    const active = task({ title: 'Active', project_id: 'p', section_id: 's1' })
    const deferred = task({ title: 'Deferred', project_id: 'p', section_id: 's1', start: '2026-11-20' })
    const sub = task({ title: 'Sub', project_id: 'p', section_id: 's1', parent_id: deferred.id })
    const parked = task({ title: 'Parked', project_id: 'p', section_id: 's2', start: 'someday' })
    const loose = task({ title: 'Loose', project_id: 'p', start: 'someday' })
    const gone = task({ title: 'Deleted section', project_id: 'p', section_id: 'gone', start: 'someday' })
    const all = [active, deferred, sub, parked, loose, gone]
    const split = splitLater(all, TODAY)
    const tree = buildTaskTree(split.active)
    const buckets = sectionBuckets('p', tree, [s1, s2])
    const base = input({ view: 'project', projectId: 'p', tasks: split.active, laterTasks: split.later, tree, buckets, sectionCount: 2 })
    // Folded by default: each Later shows its count and no rows; "No section" is listed for its Later alone.
    // A task counts once with its subtasks (count-top-level-tasks): s1's Later is Deferred with Sub.
    const folded = listGroups(base)
    expect(folded.map((g) => [g.key, g.count, g.folded ?? null, titles(g)])).toEqual([
      ['section:', 0, null, []], ['later:', 2, true, []],
      ['section:s1', 1, null, ['Active']], ['later:s1', 1, true, []],
      ['section:s2', 0, null, []], ['later:s2', 1, true, []],
    ])
    expect(folded[3]).toMatchObject({ heading: 'Later', laterOf: 's1', openKey: laterOpenKey('p', 's1') })
    // Opened on this device: its rows, the subtask nested under its deferred parent.
    const open = listGroups({ ...base, collapsed: new Set([laterOpenKey('p', 's1'), laterOpenKey('p', '')]) })
    expect(open.find((g) => g.key === 'later:s1')!.rows.map((r) => [r.task.title, r.depth, r.parent])).toEqual([['Deferred', 0, null], ['Sub', 1, deferred.id]])
    expect(titles(open.find((g) => g.key === 'later:')!)).toEqual(['Loose', 'Deleted section'])
    expect(open.find((g) => g.key === 'later:s2')!.rows).toEqual([])
    // A drop beside a Later row takes that section; the Later rows count among their own siblings.
    expect(sectionOfRows(false, [], open).get(deferred.id)).toBe('s1')
    expect(sectionOfRows(false, [], open).get(loose.id)).toBe('')
    expect(sectionOfRows(false, [], open).has(sub.id)).toBe(false)
    expect(siblingPositions(open).get(deferred.id)).toEqual({ pos: 1, size: 1 })
    // A collapsed section hides its Later as well.
    expect(listGroups({ ...base, collapsedSections: ['s1'] }).some((g) => g.key === 'later:s1')).toBe(false)
  })

  it('without sections, grouped otherwise or on the timeline, Later stays one group at the end', () => {
    const s1 = section('s1', 'p', 1)
    const active = task({ title: 'Active', project_id: 'p', section_id: 's1', priority: 1 })
    const deferred = task({ title: 'Deferred', project_id: 'p', section_id: 's1', start: '2026-11-20' })
    const tree = buildTaskTree([active])
    const buckets = sectionBuckets('p', tree, [s1])
    const base = input({ view: 'project', projectId: 'p', tasks: [active], laterTasks: [deferred], tree, buckets, sectionCount: 1 })
    const keys = (over: Partial<GroupInput>) => listGroups({ ...base, ...over }).map((g) => g.key)
    expect(keys({ timeline: true })).toEqual(['section:s1', 'later'])
    expect(keys({ sectionCount: 0, buckets: sectionBuckets('p', tree, []) })).toEqual(['all', 'later'])
    expect(keys({ display: { groupBy: 'none', sortBy: 'position', sortDir: 'asc', rowLayout: 'line' } as GroupInput['display'] })).toEqual(['all', 'later'])
    expect(keys({ display: { groupBy: 'priority', sortBy: 'position', sortDir: 'asc', rowLayout: 'line' } as GroupInput['display'] }).at(-1)).toBe('later')
    expect(listGroups({ ...base, timeline: true }).at(-1)).toMatchObject({ heading: 'Later', rows: [expect.objectContaining({ task: deferred })] })
  })

  it('the board has a column per section and "No section" only while it has cards', () => {
    const s1 = section('s1', 'p', 1)
    const one = task({ title: 'One', project_id: 'p', section_id: 's1' })
    const columns = boardColumns(sectionBuckets('p', buildTaskTree([one]), [s1]))
    expect(columns.map((c) => c.key)).toEqual(['s1'])
    const g = listGroups(input({ view: 'project', board: true, columns }))
    expect(g).toEqual([{ key: 's1', heading: null, rows: [flatRow(one)] }])
    expect(sectionOfRows(true, columns, g)).toEqual(new Map([[one.id, 's1']]))
  })

  it('the logbook has one group per day, counted in the pill rather than a note', () => {
    const done = task({ title: 'Done', completed_at: 1 })
    const g = listGroups(input({ view: 'completed', tasks: [done], logbook: { groups: [{ date: TODAY, tasks: [done] }] } }))
    expect(g).toHaveLength(1)
    expect(g[0]).toMatchObject({ key: TODAY })
    expect(g[0].note).toBeUndefined()
    expect(titles(g[0])).toEqual(['Done'])
  })

  it('a flat row whose parent is elsewhere names it in the breadcrumb', () => {
    const parent = task({ title: 'Parent' })
    const child = task({ title: 'Child', parent_id: parent.id, labels: ['l'] })
    const g = listGroups(input({ view: 'assigned', tasks: [child], taskMap: new Map([[parent.id, parent], [child.id, child]]) }))
    expect(g[0].rows[0].breadcrumb).toContain('Parent')
  })
})

// What a heading implies (task-list-presentation "Metadata language", calm-rows D3):
// one assertion per row of the spec's table that listGroups decides; the project
// chip rules are showProject in rowRenderer and the label rule is omitLabel.
describe('implied metadata', () => {
  const implied = (g: { rows: { implied?: unknown }[] }) => g.rows.map((r) => r.implied ?? null)
  const tomorrow = '2026-10-15'

  it('Today: the day and This Evening imply the date (and evening); Earlier and Blocked imply nothing', () => {
    const late = task({ due: { date: '2026-10-12' } })
    const day = task({ due: { date: TODAY, time: '10:00' } })
    const eve = task({ due: { date: TODAY }, evening: true })
    const wait = task({ due: { date: TODAY } })
    const g = listGroups(input({ view: 'today', tasks: [late, day, eve, wait], blocked: new Set([wait.id]), collapsed: new Set([BLOCKED_OPEN_KEY]) }))
    expect(g.map((x) => [x.key, implied(x)])).toEqual([
      ['earlier', [null]],
      ['today', [{ date: TODAY }]],
      ['evening', [{ date: TODAY, evening: true }]],
      ['blocked', [null]],
    ])
  })

  it('Upcoming: each date group implies its own day', () => {
    const a = task({ due: { date: tomorrow, time: '09:30' } })
    const b = task({ due: { date: '2026-10-20' } })
    const g = listGroups(input({ view: 'upcoming', tasks: [a, b] }))
    expect(g.map((x) => [x.key, implied(x)])).toEqual([[tomorrow, [{ date: tomorrow }]], ['2026-10-20', [{ date: '2026-10-20' }]]])
  })

  it('every project group implies its project; Someday also implies Someday (rows-one-system D4)', () => {
    const p1 = project('p1', 1)
    const rows = [task({ start: 'someday' }), task({ start: 'someday', project_id: 'p1' })]
    const someday = listGroups(input({ view: 'someday', tasks: rows, projects: [p1], projectMap: new Map([[p1.id, p1]]) }))
    expect(someday.map(implied)).toEqual([[{ someday: true, project: true }], [{ someday: true, project: true }]])
    for (const view of ['label', 'anytime', 'assigned'] as const) {
      expect(listGroups(input({ view, tasks: rows, projects: [p1], projectMap: new Map([[p1.id, p1]]) })).map(implied)).toEqual([[{ project: true }], [{ project: true }]])
    }
  })

  it('projects, sections, Later, trees, boards, the logbook and flat views imply nothing', () => {
    const s1 = section('s1', 'p', 1)
    const one = task({ project_id: 'p', section_id: 's1', due: { date: TODAY } })
    const later = task({ project_id: 'p', section_id: 's1', start: 'someday' })
    const tree = buildTaskTree([one])
    const buckets = sectionBuckets('p', tree, [s1])
    const sectioned = listGroups(input({ view: 'project', projectId: 'p', tree, buckets, sectionCount: 1, laterTasks: [later], collapsed: new Set([laterOpenKey('p', 's1')]) }))
    expect(sectioned.map(implied)).toEqual([[null], [null]])
    expect(listGroups(input({ view: 'inbox', tree: buildTaskTree([later]) })).map(implied)).toEqual([[null]])
    const board = listGroups(input({ view: 'project', board: true, columns: boardColumns(buckets) }))
    expect(board.map(implied)).toEqual([[null]])
    const done = task({ completed_at: 1 })
    expect(listGroups(input({ view: 'completed', tasks: [done], logbook: { groups: [{ date: TODAY, tasks: [done] }] } })).map(implied)).toEqual([[null]])
  })
})

describe('row positions and section counts', () => {
  it('siblingPositions numbers each row among its visible siblings', () => {
    const parent = task({ title: 'Parent' })
    const a = task({ title: 'A', parent_id: parent.id })
    const b = task({ title: 'B', parent_id: parent.id })
    const other = task({ title: 'Other' })
    const g = listGroups(input({ tree: buildTaskTree([parent, a, b, other]) }))
    const pos = siblingPositions(g)
    expect(pos.get(parent.id)).toEqual({ pos: 1, size: 2 })
    expect(pos.get(other.id)).toEqual({ pos: 2, size: 2 })
    expect(pos.get(b.id)).toEqual({ pos: 2, size: 2 })
  })

  it('subtaskAdds marks nothing in a flat list (quick-subtask-add)', () => {
    const parent = task({ title: 'Parent' })
    const child = task({ title: 'Child', parent_id: parent.id })
    const rows = listGroups(input({ view: 'today', tasks: [parent, child] })).flatMap((g) => g.rows)
    expect(rows.every((r) => !r.subtaskAdds)).toBe(true)
  })

  it('subtaskAdds marks each parent\'s last visible descendant in a tree', () => {
    const parent = task({ title: 'Parent' })
    const a = task({ title: 'A', parent_id: parent.id })
    const b = task({ title: 'B', parent_id: parent.id })
    const other = task({ title: 'Other' })
    const rows = listGroups(input({ tree: buildTaskTree([parent, a, b, other]) })).flatMap((g) => g.rows)
    const byTitle = (t: string) => rows.find((r) => r.task.title === t)!
    expect(byTitle('B').subtaskAdds?.map((m) => m.task.title)).toEqual(['Parent'])
    expect(byTitle('B').subtaskAdds?.[0].depth).toBe(0)
    expect(byTitle('A').subtaskAdds).toBeUndefined()
    expect(byTitle('Parent').subtaskAdds).toBeUndefined()
    expect(byTitle('Other').subtaskAdds).toBeUndefined()
  })

  it('subtaskAdds marks nothing while the subtasks are folded', () => {
    const parent = task({ title: 'Parent' })
    const a = task({ title: 'A', parent_id: parent.id })
    const rows = listGroups(input({ tree: buildTaskTree([parent, a]), collapsed: new Set([parent.id]) })).flatMap((g) => g.rows)
    expect(rows).toHaveLength(1)
    expect(rows[0].subtaskAdds).toBeUndefined()
  })

  it('subtaskAdds marks several parents ending at one row, innermost first', () => {
    const gp = task({ title: 'Grandparent' })
    const p = task({ title: 'Parent', parent_id: gp.id })
    const c = task({ title: 'Child', parent_id: p.id })
    const other = task({ title: 'Other' })
    const rows = listGroups(input({ tree: buildTaskTree([gp, p, c, other]) })).flatMap((g) => g.rows)
    const byTitle = (t: string) => rows.find((r) => r.task.title === t)!
    // 'Other' ends both subtrees at once: Parent's line, then Grandparent's.
    expect(byTitle('Child').subtaskAdds?.map((m) => m.task.title)).toEqual(['Parent', 'Grandparent'])
    expect(byTitle('Other').subtaskAdds).toBeUndefined()
  })

  it('completedBySection buckets completed tasks of the project, not skipped occurrences', () => {
    const s1 = section('s1', 'p', 1)
    const done = task({ project_id: 'p', section_id: 's1', completed_at: 1 })
    const skipped = task({ project_id: 'p', section_id: 's1', completed_at: 1, skipped: true, series_id: 'series' })
    const elsewhere = task({ project_id: 'q', completed_at: 1 })
    const m = completedBySection([done, skipped, elsewhere], 'p', new Map([[s1.id, s1]]))
    expect([...m.keys()]).toEqual(['s1'])
    expect(m.get('s1')).toEqual([done])
    expect(completedBySection([done], null, new Map()).size).toBe(0)
  })

  it('a repeating task keeps only its latest completed occurrence in the list (repeating-completed-latest)', () => {
    const s1 = section('s1', 'p', 1)
    const series = task({ id: 'water', project_id: 'p', recurrence: 'every day' })
    const old = task({ id: 'water-1', project_id: 'p', section_id: 's1', series_id: 'water', completed_at: 10 })
    const latest = task({ id: 'water-2', project_id: 'p', series_id: 'water', completed_at: 30 })
    const middle = task({ id: 'water-3', project_id: 'p', section_id: 's1', series_id: 'water', completed_at: 20 })
    const oneOff = task({ id: 'call', project_id: 'p', section_id: 's1', completed_at: 5 })
    const m = completedBySection([series, old, latest, middle, oneOff], 'p', new Map([[s1.id, s1]]))
    expect(m.get('s1')).toEqual([oneOff])
    expect(m.get('')).toEqual([latest])
    expect(latestOccurrences([old, oneOff, middle, latest]).map((t) => t.id)).toEqual(['call', 'water-2'])
    expect(withCompletedInPlace([series], [series, old, latest, middle, oneOff], 'p', null).map((t) => t.id)).toEqual(['water', 'water-2', 'call'])
    // Ticking today's occurrence hides the one before it, so the incremental patch works it out in full.
    const today = task({ id: 'water-4', project_id: 'p', series_id: 'water', completed_at: 40 })
    expect(patchCompletedBySection(m, [{ id: today.id, before: undefined, after: today }], [], 'p', new Map([[s1.id, s1]]))).toBeNull()
  })
})

// Today's Earlier group starts folded above five tasks on a device that never
// touched it (page-rhythm D5, task-list-presentation "Group headers").
describe('Earlier default collapse', () => {
  it('six tasks fold, five stay open, with no stored state', () => {
    expect(earlierCollapsed(new Set(), 6)).toBe(true)
    expect(earlierCollapsed(new Set(), 5)).toBe(false)
    expect(earlierCollapsed(new Set(), 2)).toBe(false)
  })
  it('what this device chose wins over the default', () => {
    expect(earlierCollapsed(new Set([EARLIER_OPEN_KEY]), 8)).toBe(false)
    expect(earlierCollapsed(new Set([EARLIER_KEY]), 2)).toBe(true)
  })
  it('keeps its own key, so the old Overdue collapse state does not carry over', () => {
    expect(EARLIER_KEY).toBe('today:earlier')
    expect(earlierCollapsed(new Set(['today:overdue']), 2)).toBe(false)
  })
})

describe('the Inbox list (inbox-only-inbox)', () => {
  const own = task({ title: 'Undated' })
  const tree = buildTaskTree([own])

  it('is only its own tasks, also on a device that had opened the former planned group', () => {
    expect(listGroups(input({ view: 'inbox', tasks: [own], tree })).map((g) => g.key)).toEqual(['all'])
    expect(listGroups(input({ view: 'inbox', tasks: [own], tree, collapsed: new Set(['inbox:planned:open']) })).map((g) => g.key)).toEqual(['all'])
  })

  it('Today\'s Blocked group keeps its own open key', () => {
    const waiting = task({ title: 'Waiting', due: { date: TODAY } })
    const g = listGroups(input({ view: 'today', tasks: [waiting], blocked: new Set([waiting.id]) })).find((x) => x.key === 'blocked')!
    expect(g.openKey).toBe(BLOCKED_OPEN_KEY)
  })
})

describe('keepGroups (list-rendering-at-scale D6)', () => {
  // A project with two sections, as a write sees it: a new derivation each time.
  const p = project('p', 1)
  const sections = [section('s1', 'p', 1), section('s2', 'p', 2)]
  const derive = (tasks: Task[]) => {
    const tree = buildTaskTree(tasks)
    return listGroups(input({ view: 'project', tasks, tree, buckets: sectionBuckets('p', tree, sections), sectionCount: 2, projects: [p], projectMap: new Map([['p', p]]) }))
  }
  const a = task({ title: 'A', project_id: 'p', section_id: 's1' })
  const b = task({ title: 'B', project_id: 'p', section_id: 's1' })
  const c = task({ title: 'C', project_id: 'p', section_id: 's2' })
  const d = task({ title: 'D', project_id: 'p', section_id: 's2' })

  it('keeps the whole list when nothing changed', () => {
    const first = derive([a, b, c, d])
    expect(keepGroups(first, derive([a, b, c, d]))).toBe(first)
  })

  it('gives new objects only to the changed row and its group', () => {
    const first = derive([a, b, c, d])
    const c2 = { ...c, title: 'C renamed' }
    const next = keepGroups(first, derive([a, b, c2, d]))
    expect(next).not.toBe(first)
    const [s1, s2] = next.filter((g) => g.section)
    const [o1, o2] = first.filter((g) => g.section)
    expect(s1).toBe(o1)
    expect(s2).not.toBe(o2)
    expect(s2.rows[0]).not.toBe(o2.rows[0])
    expect(s2.rows[0].task.title).toBe('C renamed')
    expect(s2.rows[1]).toBe(o2.rows[1])
  })

  it('keeps the other rows of a group a task left', () => {
    const first = derive([a, b, c, d])
    const next = keepGroups(first, derive([b, c, d]))
    const [s1] = next.filter((g) => g.section)
    const [o1] = first.filter((g) => g.section)
    expect(s1).not.toBe(o1)
    expect(titles(s1)).toEqual(['B'])
    expect(s1.rows[0]).toBe(o1.rows[1])
    expect(s1.count).toBe(1)
  })

  it('takes the new row when its place changed', () => {
    const first = derive([a, b, c, d])
    const child = { ...b, parent_id: a.id }
    const next = keepGroups(first, derive([a, child, c, d]))
    const [s1] = next.filter((g) => g.section)
    expect(s1.rows.map((r) => [r.task.title, r.depth])).toEqual([['A', 0], ['B', 1]])
    expect(s1.rows[0].hasChildren).toBe(true)
  })
})

// Display options on Today, Upcoming and the Inbox (OpenSpec change builtin-view-options).
describe('built-in view options (builtin-view-options)', () => {
  const home = project('home', 1)
  const work = project('work', 2)
  const projects = [home, work]
  const projectMap = new Map(projects.map((p) => [p.id, p]))
  const d = (kind: 'today' | 'upcoming' | 'inbox', over: Partial<ListDisplay> = {}): ListDisplay => ({ ...defaultListDisplay(kind), ...over })
  const today = (tasks: Task[], over: Partial<GroupInput> = {}) => input({ view: 'today', tasks, projects, projectMap, taskMap: new Map(tasks.map((x) => [x.id, x])), ...over })
  const shape = (groups: ListGroup[]) => groups.map((g) => [g.key, g.heading, titles(g)])

  it('with every option at its default, Today, Upcoming and the Inbox are exactly as before (D2 "Defaults")', () => {
    const late = task({ title: 'Late', due: { date: '2026-10-12' }, priority: 1 })
    const day = task({ title: 'Day', due: { date: TODAY, time: '10:00' } })
    const morning = task({ title: 'Morning', due: { date: TODAY }, day_part: 'morning' })
    const eve = task({ title: 'Eve', due: { date: TODAY }, evening: true })
    const wait = task({ title: 'Wait', due: { date: TODAY } })
    const slot = task({ title: 'Slot', due: { date: TODAY }, priority: 2 })
    const child = task({ title: 'Child', due: { date: TODAY }, parent_id: day.id })
    const next = task({ title: 'Next', due: { date: '2026-10-15' } })
    const all = [late, day, morning, eve, wait, slot, child]
    const fixtures: GroupInput[] = [
      today(all, { blocked: new Set([wait.id]), collapsed: new Set([BLOCKED_OPEN_KEY]) }),
      today(all, { dayParts: true }),
      today(all, { closedList: { limit: 2, waiting: [slot, eve] }, doneToday: [task({ title: 'Done', completed_at: 5 })], collapsed: new Set([WAITING_OPEN_KEY, DONE_OPEN_KEY]) }),
      input({ view: 'upcoming', tasks: [next, task({ title: 'Later', due: { date: '2026-10-20' } })] }),
      input({ view: 'upcoming', tasks: [late, day, eve, next], upcomingToday: true, dayParts: true }),
    ]
    for (const f of fixtures) {
      const kind = f.view as 'today' | 'upcoming'
      const withOptions = listGroups({ ...f, display: d(kind), todayDisplay: f.upcomingToday ? d('today') : undefined })
      expect(withOptions).toEqual(listGroups(f))
    }
    const inboxTasks = [task({ title: 'B', position: 2 }), task({ title: 'A', position: 1 })]
    const inbox = input({ view: 'inbox', tasks: inboxTasks, tree: buildTaskTree(inboxTasks) })
    expect(listGroups({ ...inbox, display: d('inbox') })).toEqual(listGroups(inbox))
  })

  // Issue 2608 (slot-list-order): a slotted task sorts at its slot's start, the time its row shows.
  describe('calendar slots in the Due date order (slot-list-order)', () => {
    const TOMORROW = '2026-10-15'
    const wedding1 = task({ title: 'Wedding 1', due: { date: TOMORROW } })
    const wedding2 = task({ title: 'Wedding 2', due: { date: TOMORROW } })
    const shower = task({ title: 'Shower', due: { date: TOMORROW } })
    const dog = task({ title: 'Dog', due: { date: TOMORROW } })
    const breakfast = task({ title: 'Breakfast', due: { date: TOMORROW, time: '10:45' } })
    const loose = task({ title: 'Loose', due: { date: TOMORROW } })
    const starts = new Map([[wedding1.id, '13:30'], [wedding2.id, '13:30'], [shower.id, '08:00'], [dog.id, '08:00']])
    const slotStart = (x: Task) => starts.get(x.id) ?? null
    const tasks = [wedding1, wedding2, shower, dog, breakfast, loose]
    const upcoming = (over: Partial<GroupInput> = {}) => listGroups(input({ view: 'upcoming', tasks, taskMap: new Map(tasks.map((x) => [x.id, x])), slotStart, ...over }))
    const day = (groups: ListGroup[]) => titles(groups.find((g) => g.key === TOMORROW)!)

    it('Upcoming lists a slot\'s tasks at its start, by default and ascending', () => {
      const ordered = ['Shower', 'Dog', 'Breakfast', 'Wedding 1', 'Wedding 2', 'Loose']
      expect(day(upcoming())).toEqual(ordered)
      expect(day(upcoming({ display: d('upcoming', { sortBy: 'due', sortDir: 'asc' }) }))).toEqual(ordered)
    })

    it('descending reverses the times; a task without a time or a slot stays first, as before', () => {
      expect(day(upcoming({ display: d('upcoming', { sortBy: 'due', sortDir: 'desc' }) }))).toEqual(['Loose', 'Wedding 1', 'Wedding 2', 'Breakfast', 'Shower', 'Dog'])
    })

    it('with day parts on, a slotted task keeps its own part and sorts by the slot\'s start within it', () => {
      const morningRun = task({ title: 'Run', due: { date: TOMORROW }, day_part: 'morning' })
      const all = [...tasks, morningRun]
      // No part of their own: the slots' tasks rank with the untimed ones, before Morning, in slot order.
      expect(day(upcoming({ tasks: all, dayParts: true }))).toEqual(['Shower', 'Dog', 'Wedding 1', 'Wedding 2', 'Loose', 'Breakfast', 'Run'])
    })

    it('Manual order keeps placed tasks and orders the others by the slot\'s start', () => {
      const manualOrder = new Map([[loose.id, 0]])
      expect(day(upcoming({ display: d('upcoming', { sortBy: 'position' }), manualOrder }))).toEqual(['Loose', 'Shower', 'Dog', 'Breakfast', 'Wedding 1', 'Wedding 2'])
    })

    it('Today orders its day the same way', () => {
      const todays = tasks.map((x) => ({ ...x, due: x.due && { ...x.due, date: TODAY } }))
      const g = listGroups(today(todays, { slotStart: (x) => starts.get(x.id) ?? null }))
      expect(titles(g.find((x) => x.key === 'today')!)).toEqual(['Shower', 'Dog', 'Breakfast', 'Wedding 1', 'Wedding 2', 'Loose'])
    })

    it('without slots nothing changes', () => {
      // The list arrives in the Due date order, as upcomingList sorts it.
      const sorted = [breakfast, wedding1, wedding2, shower, dog, loose]
      expect(upcoming({ tasks: sorted, slotStart: undefined })).toEqual(upcoming({ tasks: sorted, slotStart: () => null }))
      expect(upcoming({ slotStart: undefined, display: d('upcoming', { sortBy: 'due', sortDir: 'desc' }) })).toEqual(upcoming({ slotStart: () => null, display: d('upcoming', { sortBy: 'due', sortDir: 'desc' }) }))
    })
  })

  it('Today by project: Earlier first with its late task, then the projects, then Blocked folded (D3)', () => {
    const late = task({ title: 'Late', due: { date: '2026-10-13' }, project_id: 'home' })
    const w1 = task({ title: 'W1', due: { date: TODAY }, project_id: 'work' })
    const w2 = task({ title: 'W2', due: { date: TODAY }, project_id: 'work', evening: true })
    const h1 = task({ title: 'H1', due: { date: TODAY }, project_id: 'home', day_part: 'morning' })
    const stuck = task({ title: 'Stuck', due: { date: TODAY }, project_id: 'work' })
    const g = listGroups(today([late, w1, w2, h1, stuck], { blocked: new Set([stuck.id]), dayParts: true, display: d('today', { groupBy: 'project' }) }))
    expect(shape(g)).toEqual([['earlier', 'Earlier', ['Late']], ['day:home', 'HOME', ['H1']], ['day:work', 'WORK', ['W1', 'W2']], ['blocked', 'Blocked', []]])
    expect(g[3]).toMatchObject({ folded: true, count: 1 })
    expect(g[1]).toMatchObject({ named: true })
    // The heading names the project, the date stays implied, and the part of the day shows on the row.
    expect(g[1].rows[0].implied).toEqual({ date: TODAY, project: true })
    expect(g[0].rows[0].implied).toBeUndefined()
    // Only Time of day's headings take drops.
    expect(g.some((x) => x.dropPart)).toBe(false)
  })

  it('Today by project names the tasks without a project "No project", since they are not in the Inbox (issue 2137)', () => {
    const loose = task({ title: 'From the phone', due: { date: TODAY } })
    const w1 = task({ title: 'W1', due: { date: TODAY }, project_id: 'work' })
    const g = listGroups(today([loose, w1], { display: d('today', { groupBy: 'project' }) }))
    expect(shape(g)).toEqual([['day:inbox', 'No project', ['From the phone']], ['day:work', 'WORK', ['W1']]])
    const up = listGroups(input({ view: 'upcoming', tasks: [loose, w1], projects, projectMap, upcomingToday: true, todayDisplay: d('today', { groupBy: 'project' }) }))
    expect(up.find((x) => x.key === 'day:inbox')?.heading).toBe('No project')
  })

  it('Someday, Anytime and a label head tasks without a project "Inbox" only when all are Inbox tasks (inbox-drop-unplaces D3)', () => {
    const parked = task({ title: 'Learn Welsh', start: 'someday' })
    const loose = task({ title: 'Loose' })
    const dated = task({ title: 'Dated', due: { date: TODAY }, labels: ['l1'] })
    const head = (over: Partial<GroupInput>) => listGroups(input({ projects, projectMap, ...over })).find((g) => g.key === 'inbox')?.heading
    expect(head({ view: 'someday', tasks: [parked] })).toBe('No project')
    expect(head({ view: 'anytime', tasks: [loose] })).toBe('Inbox')
    expect(head({ view: 'label', tasks: [{ ...loose, labels: ['l1'] }, dated] })).toBe('No project')
  })

  it('Today by priority, label and None: each task once, the part of the day on its row', () => {
    const l1 = { id: 'l1', name: 'Calls', color: '#000', position: 1, created_at: 0, deleted_at: null } as Label
    const l2 = { id: 'l2', name: 'Errands', color: '#000', position: 2, created_at: 0, deleted_at: null } as Label
    const late = task({ title: 'Late', due: { date: '2026-10-13' } })
    const a = task({ title: 'A', due: { date: TODAY }, priority: 2, labels: ['l2', 'l1'] })
    const b = task({ title: 'B', due: { date: TODAY }, evening: true })
    expect(shape(listGroups(today([a, b], { display: d('today', { groupBy: 'priority' }) })))).toEqual([['day:p2', 'Priority 2', ['A']], ['day:p4', 'No priority', ['B']]])
    const byLabel = listGroups(today([a, b], { labels: [l1, l2], display: d('today', { groupBy: 'label' }) }))
    expect(shape(byLabel)).toEqual([['day:l1', 'Calls', ['A']], ['day:none', 'No label', ['B']]])
    expect(byLabel[0].named).toBe(true)
    expect(byLabel[1].rows[0].implied).toEqual({ date: TODAY })
    expect(shape(listGroups(today([a, b], { display: d('today', { groupBy: 'none' }) })))).toEqual([['day:all', null, ['A', 'B']]])
    expect(shape(listGroups(today([late, a, b], { display: d('today', { groupBy: 'none' }) })))).toEqual([['earlier', 'Earlier', ['Late']], ['day:all', 'Today', ['A', 'B']]])
  })

  it('Today by assignee: you first, Unassigned last, Earlier in place (group-by-assignee)', () => {
    const late = task({ title: 'Late', due: { date: '2026-10-13' }, assignee_id: 'u-me' })
    const mine = task({ title: 'Mine', due: { date: TODAY }, assignee_id: 'u-me' })
    const free = task({ title: 'Free', due: { date: TODAY } })
    const people = { me: 'u-me', members: [{ userId: 'u-me', name: 'Me', email: 'me@x' }, { userId: 'u-jo', name: 'Jo', email: 'jo@x' }] }
    const g = listGroups(today([late, mine, free], { people, display: d('today', { groupBy: 'assignee' }) }))
    expect(shape(g)).toEqual([['earlier', 'Earlier', ['Late']], ['day:person:u-me', 'You', ['Mine']], ['day:person:', 'Unassigned', ['Free']]])
    expect(g[1].daySlot && !g[1].named).toBe(true)
  })

  it('Today by deadline: the day\'s own tasks under their deadline, Earlier and Blocked in place (group-by-deadline)', () => {
    const late = task({ title: 'Late', due: { date: '2026-10-13' }, deadline: '2026-10-13' })
    const over = task({ title: 'Over', due: { date: TODAY }, deadline: '2026-10-12' })
    const now = task({ title: 'Now', due: { date: TODAY }, deadline: TODAY })
    const next = task({ title: 'Next', due: { date: TODAY }, deadline: '2026-10-15', priority: 1 })
    const next2 = task({ title: 'Next p4', due: { date: TODAY }, deadline: '2026-10-15', evening: true })
    const free = task({ title: 'Free', due: { date: TODAY } })
    const stuck = task({ title: 'Stuck', due: { date: TODAY }, deadline: TODAY })
    const g = listGroups(today([late, over, now, next2, next, free, stuck], { blocked: new Set([stuck.id]), display: d('today', { groupBy: 'deadline', sortBy: 'priority', sortDir: 'desc' }) }))
    expect(shape(g)).toEqual([
      ['earlier', 'Earlier', ['Late']],
      ['day:deadline:overdue', 'Deadline passed', ['Over']],
      ['day:deadline:today', 'Today', ['Now']],
      ['day:deadline:tomorrow', 'Tomorrow', ['Next', 'Next p4']],
      ['day:deadline:none', 'No deadline', ['Free']],
      ['blocked', 'Blocked', []],
    ])
    // Generated headings that take no drops, the date implied, the part of the day on the row.
    expect(g.slice(1, 5).every((x) => !x.named && !x.dropDay && !x.dropPart && x.daySlot && !x.daySlot.part && x.daySlot.date === undefined)).toBe(true)
    expect(g[3].rows[1].implied).toEqual({ date: TODAY })
  })

  it('Order inside Earlier: by priority, descending, the priority-1 task first', () => {
    const mon = task({ title: 'Monday p3', due: { date: '2026-10-12' }, priority: 3 })
    const tue = task({ title: 'Tuesday p1', due: { date: '2026-10-13' }, priority: 1 })
    const g = listGroups(today([mon, tue], { display: d('today', { sortBy: 'priority', sortDir: 'desc' }) }))
    expect(shape(g)).toEqual([['earlier', 'Earlier', ['Tuesday p1', 'Monday p3']], ['today', 'Today', []]])
    // Default: due first.
    expect(titles(listGroups(today([mon, tue]))[0])).toEqual(['Monday p3', 'Tuesday p1'])
  })

  it('Slots do not move: ordered by title, the slots are listed by title and Waiting keeps its fill order', () => {
    const [e, c, a, d1, b] = ['E', 'C', 'A', 'D', 'B'].map((title) => task({ title, due: { date: TODAY } }))
    const closedList = { limit: 3, waiting: [b, d1] }
    const g = listGroups(today([e, c, a, d1, b], { closedList, collapsed: new Set([WAITING_OPEN_KEY]), display: d('today', { sortBy: 'title' }) }))
    expect(shape(g)).toEqual([['today', null, ['A', 'C', 'E']], ['waiting', 'Waiting for a slot', ['B', 'D']]])
    expect(g[1].count).toBe(2)
  })

  it('Done today stays newest first whatever the order', () => {
    const one = task({ title: 'Older', completed_at: 1 })
    const two = task({ title: 'Newer', completed_at: 2 })
    const g = listGroups(today([task({ title: 'X', due: { date: TODAY } })], { doneToday: [two, one], collapsed: new Set([DONE_OPEN_KEY]), display: d('today', { sortBy: 'title' }) }))
    expect(titles(g.find((x) => x.key === 'done')!)).toEqual(['Newer', 'Older'])
  })

  it('Upcoming by priority: each day by priority, still one group per day that takes drops (D4)', () => {
    const thu = '2026-10-15'
    const timed = task({ title: 'p4 at nine', due: { date: thu, time: '09:00' }, priority: 4 })
    const urgent = task({ title: 'p1', due: { date: thu }, priority: 1 })
    const fri = task({ title: 'Friday', due: { date: '2026-10-16' } })
    const base = input({ view: 'upcoming', tasks: [timed, urgent, fri] })
    expect(shape(listGroups(base)).map((x) => x[2])).toEqual([['p4 at nine', 'p1'], ['Friday']])
    const g = listGroups({ ...base, display: d('upcoming', { sortBy: 'priority', sortDir: 'desc' }) })
    expect(g.map((x) => [x.key, titles(x), x.dropDay])).toEqual([[thu, ['p1', 'p4 at nine'], thu], ['2026-10-16', ['Friday'], '2026-10-16']])
    const titleDesc = listGroups({ ...base, display: d('upcoming', { sortBy: 'title', sortDir: 'desc' }) })
    expect(titles(titleDesc[0])).toEqual(['p4 at nine', 'p1'])
  })

  it('Start with Today: the Today groups follow Today\'s options, Tomorrow onwards Upcoming\'s (D4)', () => {
    const late = task({ title: 'Late', due: { date: '2026-10-13' }, project_id: 'home' })
    const w = task({ title: 'Work today', due: { date: TODAY }, project_id: 'work' })
    const h = task({ title: 'Home today', due: { date: TODAY }, project_id: 'home' })
    const z = task({ title: 'Zebra', due: { date: '2026-10-15' }, priority: 1 })
    const a = task({ title: 'Apple', due: { date: '2026-10-15' }, priority: 4 })
    const g = listGroups(input({
      view: 'upcoming', tasks: [late, w, h, z, a], projects, projectMap, upcomingToday: true,
      display: d('upcoming', { sortBy: 'title' }), todayDisplay: d('today', { groupBy: 'project' }),
    }))
    expect(shape(g)).toEqual([['earlier', 'Earlier', ['Late']], ['day:home', 'HOME', ['Home today']], ['day:work', 'WORK', ['Work today']], ['2026-10-15', 'Tomorrow', ['Apple', 'Zebra']]])
    // The headings of another grouping take no drop.
    expect(g.filter((x) => x.key.startsWith('day:')).every((x) => !x.dropDay)).toBe(true)
  })

  it('Start with Today: Today grouped by deadline lists its tasks as one Today group, so no second Tomorrow sits above Upcoming\'s (group-by-deadline D1)', () => {
    const late = task({ title: 'Late', due: { date: '2026-10-13' } })
    const w = task({ title: 'Due today, deadline tomorrow', due: { date: TODAY }, deadline: '2026-10-15' })
    const h = task({ title: 'Due today, deadline passed', due: { date: TODAY }, deadline: '2026-10-10' })
    const z = task({ title: 'Zebra', due: { date: '2026-10-15' } })
    const g = listGroups(input({
      view: 'upcoming', tasks: [late, w, h, z], projects, projectMap, upcomingToday: true,
      display: d('upcoming', { sortBy: 'title' }), todayDisplay: d('today', { groupBy: 'deadline', sortBy: 'title' }),
    }))
    expect(shape(g)).toEqual([['earlier', 'Earlier', ['Late']], ['day:all', 'Today', ['Due today, deadline passed', 'Due today, deadline tomorrow']], ['2026-10-15', 'Tomorrow', ['Zebra']]])
    expect(g.filter((x) => x.heading === 'Tomorrow')).toHaveLength(1)
    // Today itself keeps the deadline groups.
    const today = listGroups(input({ view: 'today', tasks: [w, h], projects, projectMap, display: d('today', { groupBy: 'deadline' }) }))
    expect(today.map((x) => x.heading)).toEqual(['Deadline passed', 'Tomorrow'])
  })

  it('Grouped by priority, renamed levels head their groups in the order 1 to 4 (priority-names)', () => {
    setPriorityNames(['Must', 'Should', '', ''])
    const tasks = [task({ title: 'D', priority: 4 }), task({ title: 'B', priority: 2 }), task({ title: 'C', priority: 3 }), task({ title: 'A', priority: 1 })]
    const g = listGroups(input({ view: 'inbox', tasks, tree: buildTaskTree(tasks), display: d('inbox', { groupBy: 'priority' }) }))
    expect(g.map((x) => [x.key, x.heading])).toEqual([['p1', 'Must'], ['p2', 'Should'], ['p3', 'Priority 3'], ['p4', 'No priority']])
    expect(tasks.map((x) => x.priority)).toEqual([4, 2, 3, 1])
  })

  it('Inbox by priority: a subtask stays under its parent, indented, in its manual order (D6)', () => {
    const parent = task({ title: 'Parent p2', priority: 2 })
    const sub = task({ title: 'Sub p4', priority: 4, parent_id: parent.id })
    const other = task({ title: 'Other p4', priority: 4 })
    const tasks = [parent, sub, other]
    const g = listGroups(input({ view: 'inbox', tasks, tree: buildTaskTree(tasks), display: d('inbox', { groupBy: 'priority' }) }))
    expect(g.map((x) => [x.key, x.heading, x.rows.map((r) => [r.task.title, r.depth])])).toEqual([
      ['p2', 'Priority 2', [['Parent p2', 0], ['Sub p4', 1]]],
      ['p4', 'No priority', [['Other p4', 0]]],
    ])
    // Ordered by title, descending: top-level tasks only.
    const byTitle = listGroups(input({ view: 'inbox', tasks, tree: buildTaskTree(tasks), display: d('inbox', { sortBy: 'title', sortDir: 'desc' }) }))
    expect(byTitle[0].rows.map((r) => r.task.title)).toEqual(['Parent p2', 'Sub p4', 'Other p4'])
  })

  it('Inbox by deadline: a subtask stays under its parent, whatever its own deadline', () => {
    const parent = task({ title: 'Parent', deadline: '2026-10-20' })
    const sub = task({ title: 'Sub', deadline: TODAY, parent_id: parent.id })
    const other = task({ title: 'Other' })
    const tasks = [parent, sub, other]
    const g = listGroups(input({ view: 'inbox', tasks, tree: buildTaskTree(tasks), display: d('inbox', { groupBy: 'deadline' }) }))
    expect(g.map((x) => [x.key, x.rows.map((r) => [r.task.title, r.depth])])).toEqual([
      ['deadline:2026-10-20', [['Parent', 0], ['Sub', 1]]],
      ['deadline:none', [['Other', 0]]],
    ])
  })

  describe('Nest subtasks (D5)', () => {
    const nested = d('today', { subtasks: true })
    const rows = (g: ListGroup) => g.rows.map((r) => [r.task.title, r.depth, r.breadcrumb])

    it.each(['day', 'project'] as const)('adds context at every depth under regular Today parents only (%s)', (groupBy) => {
      const plan = task({ title: 'Plan', project_id: home.id, due: { date: TODAY } })
      const todayChild = task({ title: 'Today child', project_id: home.id, parent_id: plan.id, due: { date: TODAY }, position: 20 })
      const later = task({ title: 'Later', project_id: home.id, parent_id: plan.id, due: { date: '2026-10-16' }, position: 10 })
      const undated = task({ title: 'Undated', project_id: home.id, parent_id: todayChild.id })
      const leafChild = task({ title: 'Later grandchild', project_id: home.id, parent_id: later.id })
      const dueGrandchild = task({ title: 'Due grandchild', project_id: home.id, parent_id: later.id, due: { date: TODAY } })
      const earlier = task({ title: 'Earlier', project_id: home.id, parent_id: plan.id, due: { date: '2026-10-13' } })
      const parked = task({ title: 'Parked', project_id: home.id, parent_id: plan.id, start: 'someday' })
      const done = task({ title: 'Done', project_id: home.id, parent_id: plan.id, completed_at: 1 })
      const graduated = task({ title: 'Graduated habit', project_id: home.id, parent_id: plan.id, habit_graduated_at: 1 })
      const all = [plan, todayChild, later, undated, leafChild, dueGrandchild, earlier, parked, done, graduated]
      const options = { taskMap: new Map(all.map((t) => [t.id, t])), display: { ...nested, groupBy } }
      const listed = [earlier, plan, todayChild, dueGrandchild]
      const g = listGroups(today(listed, options))
      expect(titles(g[0])).toEqual(['Earlier'])
      expect(g[1].rows.map((r) => [r.task.title, r.depth, !!r.contextual])).toEqual([
        ['Plan', 0, false], ['Later', 1, true], ['Later grandchild', 2, true], ['Today child', 1, false],
        ['Undated', 2, true], ['Due grandchild', 0, false],
      ])
      expect(g[1].rows.find((r) => r.task.id === later.id)).toMatchObject({ hasChildren: true, collapsed: false })
      expect(titles(listGroups(today(listed, { ...options, collapsed: new Set([later.id]) }))[1])).toEqual(['Plan', 'Later', 'Today child', 'Undated', 'Due grandchild'])
      expect(titles(listGroups(today(listed, { ...options, collapsed: new Set([plan.id]) }))[1])).toEqual(['Plan', 'Due grandchild'])
      expect(titles(listGroups(today(listed, { ...options, display: { ...options.display, subtasks: false } }))[1])).not.toContain('Later')
      const upcoming = listGroups({ ...today([...listed, later], options), view: 'upcoming', upcomingToday: true, todayDisplay: options.display })
      expect(upcoming.flatMap((group) => group.rows).filter((r) => r.task.id === later.id).map((r) => r.depth)).toEqual([0])
    })

    it('keeps reached start and deadline dates ordinary and respects Today visibility for contextual rows', () => {
      const parent = task({ title: 'Parent', project_id: home.id, due: { date: TODAY } })
      const step = { project_id: home.id, parent_id: parent.id, due: { date: '2026-10-16' } }
      const started = task({ ...step, title: 'Started', start: TODAY })
      const deadline = task({ ...step, title: 'Deadline today', deadline: TODAY })
      const later = task({ ...step, title: 'Later', start: '2026-10-16' })
      const filtered = task({ ...step, title: 'Outside duration' })
      const assigned = task({ ...step, title: 'Other member', assignee_id: 'other' })
      const all = [parent, started, deadline, later, filtered, assigned]
      const options = {
        taskMap: new Map(all.map((item) => [item.id, item])),
        display: nested,
        todayContextFilter: { me: 'me', matches: (item: Task) => item.id !== filtered.id },
      }
      const regular = [parent, started, deadline]
      const rowsOf = (tasks: Task[], over: Partial<GroupInput> = {}) => listGroups(today(tasks, { ...options, ...over })).flatMap((group) => group.rows)
      const rows = rowsOf(regular)
      expect(rows.filter((row) => row.contextual).map((row) => row.task.id)).toEqual([later.id])
      expect(rows.filter((row) => !row.contextual).map((row) => row.task.id)).toEqual(regular.map((item) => item.id))
      const rescheduled = { ...later, due: { date: TODAY } }
      const changed = new Map(options.taskMap).set(later.id, rescheduled)
      expect(rowsOf([...regular, rescheduled], { taskMap: changed }).filter((row) => row.task.id === later.id).map((row) => !!row.contextual)).toEqual([false])
    })

    it('parent and child due today: nested to any depth', () => {
      const plan = task({ title: 'Plan trip', due: { date: TODAY } })
      const book = task({ title: 'Book flights', due: { date: TODAY }, parent_id: plan.id })
      const compare = task({ title: 'Compare prices', due: { date: TODAY }, parent_id: book.id })
      const g = listGroups(today([compare, book, plan], { display: nested }))
      expect(rows(g[0])).toEqual([['Plan trip', 0, null], ['Book flights', 1, null], ['Compare prices', 2, null]])
      expect(g[0].rows[0]).toMatchObject({ hasChildren: true, parent: null })
      const pos = siblingPositions(g)
      expect(pos.get(book.id)).toEqual({ pos: 1, size: 1 })
      // Off: flat, each with its breadcrumb, as before.
      expect(listGroups(today([compare, book, plan])).flatMap((x) => x.rows.map((r) => r.depth))).toEqual([0, 0, 0])
    })

    it('parent in another group: the child stays a row of its own with the breadcrumb', () => {
      const plan = task({ title: 'Plan trip', due: { date: '2026-10-13' } })
      const book = task({ title: 'Book flights', due: { date: TODAY }, parent_id: plan.id })
      const g = listGroups(today([plan, book], { display: nested }))
      expect(g.map((x) => [x.key, rows(x)])).toEqual([['earlier', [['Plan trip', 0, null]]], ['today', [['Book flights', 0, 'Plan trip']]]])
    })

    it('parent not in the view: listed once with its breadcrumb, the parent not shown', () => {
      const plan = task({ title: 'Plan trip' })
      const compare = task({ title: 'Compare prices', due: { date: TODAY }, parent_id: plan.id })
      const g = listGroups(today([compare], { display: nested, taskMap: new Map([[plan.id, plan], [compare.id, compare]]) }))
      expect(g.map(rows)).toEqual([[['Compare prices', 0, 'Plan trip']]])
    })

    it('collapsed on this device: the subtasks are hidden, the parent row says so', () => {
      const plan = task({ title: 'Plan trip', due: { date: TODAY } })
      const book = task({ title: 'Book flights', due: { date: TODAY }, parent_id: plan.id })
      const g = listGroups(today([plan, book], { display: nested, collapsed: new Set([plan.id]) }))
      expect(rows(g[0])).toEqual([['Plan trip', 0, null]])
      expect(g[0].rows[0]).toMatchObject({ collapsed: true, hasChildren: true })
    })

    it('the order sorts top-level rows; subtasks keep their manual order; Upcoming nests within a day', () => {
      const p = task({ title: 'Parent', due: { date: '2026-10-15' }, priority: 4 })
      const c2 = task({ title: 'Second', due: { date: '2026-10-15' }, parent_id: p.id, position: 2, priority: 1 })
      const c1 = task({ title: 'First', due: { date: '2026-10-15' }, parent_id: p.id, position: 1, priority: 4 })
      const solo = task({ title: 'Solo', due: { date: '2026-10-15' }, priority: 1 })
      const tasks = [p, c2, c1, solo]
      const g = listGroups(input({ view: 'upcoming', tasks, taskMap: new Map(tasks.map((x) => [x.id, x])), display: d('upcoming', { subtasks: true, sortBy: 'priority', sortDir: 'desc' }) }))
      expect(rows(g[0])).toEqual([['Solo', 0, null], ['Parent', 0, null], ['First', 1, null], ['Second', 1, null]])
      expect(g[0].rows[2].implied).toEqual({ date: '2026-10-15' })
    })
  })

  it('a write under a non-default option keeps the rows and groups it did not change (D3, risks)', () => {
    const a = task({ title: 'A', due: { date: TODAY }, project_id: 'home' })
    const b = task({ title: 'B', due: { date: TODAY }, project_id: 'work' })
    const c = task({ title: 'C', due: { date: TODAY }, project_id: 'work' })
    const display = d('today', { groupBy: 'project', sortBy: 'title', subtasks: true })
    const first = listGroups(today([a, b, c], { display }))
    expect(keepGroups(first, listGroups(today([a, b, c], { display })))).toBe(first)
    const c2: Task = { ...c, priority: 1 }
    const next = keepGroups(first, listGroups(today([a, b, c2], { display })))
    expect(next[0]).toBe(first[0])
    expect(next[1]).not.toBe(first[1])
    expect(next[1].rows[0]).toBe(first[1].rows[0])
  })
})

// Nest subtasks on Anytime, Someday and Assigned to me (OpenSpec change nest-subtasks-more-views).
describe('Nest subtasks in Anytime, Someday and Assigned to me (nest-subtasks-more-views)', () => {
  const home = project('home', 1)
  const work = project('work', 2)
  const projects = [home, work]
  const projectMap = new Map(projects.map((p) => [p.id, p]))
  const nested = (kind: 'anytime' | 'someday' | 'assigned'): ListDisplay => listDisplayOf(kind, { [`${kind}_subtasks`]: 'nested' })
  const viewInput = (view: 'anytime' | 'someday' | 'assigned', tasks: Task[], over: Partial<GroupInput> = {}): GroupInput =>
    input({ view, tasks, projects, projectMap, taskMap: new Map(tasks.map((x) => [x.id, x])), ...over })
  const shape = (g: ListGroup) => g.rows.map((r) => [r.task.title, r.depth, r.breadcrumb])

  it('nests a matching subtask under its parent in the same project group, top-level rows in the view order and subtasks in manual order', () => {
    const parent = task({ title: 'Parent', project_id: 'home', position: 1 })
    const second = task({ title: 'Second', project_id: 'home', parent_id: parent.id, position: 3 })
    const first = task({ title: 'First', project_id: 'home', parent_id: parent.id, position: 2 })
    const solo = task({ title: 'Solo', project_id: 'home', position: 4 })
    const grandchild = task({ title: 'Grandchild', project_id: 'home', parent_id: first.id, position: 5 })
    // The view's order puts the parent before its subtasks and Solo after them (Anytime and Someday sort by position).
    const tasks = [parent, first, second, solo, grandchild]
    for (const view of ['anytime', 'someday'] as const) {
      const g = listGroups(viewInput(view, tasks, { display: nested(view) }))
      expect(g.map((x) => x.key), view).toEqual(['home'])
      expect(shape(g[0]), view).toEqual([
        ['Parent', 0, null], ['First', 1, null], ['Grandchild', 2, null], ['Second', 1, null], ['Solo', 0, null],
      ])
      expect(g[0].rows[0]).toMatchObject({ parent: null, hasChildren: true, collapsed: false })
      expect(g[0].rows[1]).toMatchObject({ parent: parent.id, hasChildren: true })
      expect(g[0].rows[2]).toMatchObject({ parent: first.id, hasChildren: false })
      // The project heading names the project, so every row still leaves it out.
      expect(g[0].rows.every((r) => r.implied?.project === true)).toBe(true)
      if (view === 'someday') expect(g[0].rows.every((r) => r.implied?.someday === true)).toBe(true)
    }
    // Assigned to me keeps its due-then-priority view order for top-level rows; a subtask stays with its parent.
    const dueSolo = task({ title: 'Due solo', project_id: 'home', due: { date: '2026-10-15' }, priority: 1, position: 3 })
    const dueParent = task({ title: 'Due parent', project_id: 'home', due: { date: '2026-10-15' }, priority: 4, position: 2 })
    const dueChild = task({ title: 'Due child', project_id: 'home', due: { date: '2026-10-15' }, priority: 4, position: 1, parent_id: dueParent.id })
    const assignedTasks = [dueSolo, dueChild, dueParent]
    const assigned = listGroups(viewInput('assigned', assignedTasks, { display: nested('assigned') }))
    expect(shape(assigned[0])).toEqual([['Due solo', 0, null], ['Due parent', 0, null], ['Due child', 1, null]])
    // Off: every row is flat with its breadcrumb, as before.
    const flat = listGroups(viewInput('anytime', tasks, { display: defaultListDisplay('anytime') }))
    expect(flat[0].rows.map((r) => [r.task.title, r.depth])).toEqual([['Parent', 0], ['First', 0], ['Second', 0], ['Solo', 0], ['Grandchild', 0]])
    expect(flat[0].rows[1].breadcrumb).toBe('Parent')
  })

  it('keeps a subtask top-level with the breadcrumb naming its parent when the parent is not listed in the group', () => {
    const parent = task({ title: 'Plan trip', project_id: 'home' })
    const child = task({ title: 'Book flights', project_id: 'home', parent_id: parent.id })
    const otherProject = task({ title: 'Other project parent', project_id: 'work' })
    const crossProject = task({ title: 'In another group', project_id: 'home', parent_id: otherProject.id })
    const tasks = [child, crossProject]
    const taskMap = new Map([parent, otherProject, child, crossProject].map((x) => [x.id, x]))
    for (const view of ['anytime', 'someday', 'assigned'] as const) {
      const g = listGroups(viewInput(view, tasks, { display: nested(view), taskMap }))
      expect(shape(g[0]), view).toEqual([['Book flights', 0, 'Plan trip'], ['In another group', 0, 'Other project parent']])
      expect(g.flatMap((x) => x.rows.map((r) => r.task.title))).not.toContain('Plan trip')
      expect(g.flatMap((x) => x.rows.map((r) => r.task.title))).not.toContain('Other project parent')
    }
  })

  it('folds a parent on this device and leaves its children out until opened', () => {
    const parent = task({ title: 'Parent', project_id: 'home' })
    const child = task({ title: 'Child', project_id: 'home', parent_id: parent.id })
    const g = listGroups(viewInput('anytime', [parent, child], { display: nested('anytime'), collapsed: new Set([parent.id]) }))
    expect(shape(g[0])).toEqual([['Parent', 0, null]])
    expect(g[0].rows[0]).toMatchObject({ hasChildren: true, collapsed: true })
    const closed = listGroups(viewInput('anytime', [parent, child], { display: nested('anytime') }))
    expect(shape(closed[0])).toEqual([['Parent', 0, null], ['Child', 1, null]])
  })
})

// A project's sub-projects open in place (OpenSpec change subproject-inline).
describe('sub-projects in the list', () => {
  const home = project('home', 1)
  const tree = buildProjectTree([home, project('garden', 1, { parent_id: 'home' }), project('beds', 1, { parent_id: 'garden' }), project('kitchen', 2, { parent_id: 'home' })])
  const mow = task({ title: 'Mow', project_id: 'garden', position: 2 })
  const edge = task({ title: 'Edge', project_id: 'garden', parent_id: mow.id })
  const weed = task({ title: 'Weed', project_id: 'garden', position: 1, section_id: 's1' })
  const mulch = task({ title: 'Mulch', project_id: 'beds' })
  const paint = task({ title: 'Paint', project_id: 'home' })
  const list = (over: Partial<SubProjectList> = {}): SubProjectList => ({
    children: tree.nodes.get('home')!.children, counts: new Map([['garden', 4], ['beds', 1], ['kitchen', 0]]), offered: true,
    tasks: new Map([['garden', [weed, mow, edge]], ['beds', [mulch]]]), sections: [section('s1', 'garden', 1)], ...over,
  })
  const groups = (open: string[], over: Partial<GroupInput> = {}, sub?: Partial<SubProjectList>) => listGroups(input({
    view: 'project', projectId: 'home', tasks: [paint], tree: buildTaskTree([paint]), subProjects: true,
    collapsed: new Set(open.map(inlineOpenKey)), subProjectList: list(sub), ...over,
  }))
  const outline = (gs: ListGroup[]) => gs.map((g) => `${g.key}${g.depth ? `@${g.depth}` : ''}${g.rows.length ? `:${titles(g).join(',')}` : ''}`)

  it('leads with the Sub-projects bar and a folded group per sub-project, the arrow only where there is something to show', () => {
    const gs = groups([])
    expect(outline(gs)).toEqual(['sub-projects', 'sub-project:garden', 'sub-project:kitchen', 'all:Paint'])
    expect(gs[0]).toMatchObject({ heading: 'Sub-projects', count: 2, folded: false, openKey: subProjectsFoldedKey('home') })
    expect(gs[1]).toMatchObject({ subProject: 'garden', heading: 'GARDEN', count: 4, depth: 0, folded: true, openKey: inlineOpenKey('garden') })
    // Kitchen has no open task and no sub-project: no arrow.
    expect(gs[2].openKey).toBeUndefined()
    // The Tasks bar takes a dropped task back to the project.
    expect(gs[3]).toMatchObject({ heading: 'Tasks', dropProject: 'home' })
  })

  it("shows an open sub-project's tasks in section order with their subtasks, then its sub-projects one depth in", () => {
    expect(outline(groups(['garden']))).toEqual(['sub-projects', 'sub-project:garden:Mow,Edge,Weed', 'sub-project:beds@1', 'sub-project:kitchen', 'all:Paint'])
    const gs = groups(['garden', 'beds'])
    expect(outline(gs)).toEqual(['sub-projects', 'sub-project:garden:Mow,Edge,Weed', 'sub-project:beds@1:Mulch', 'sub-project:kitchen', 'all:Paint'])
    // The subtask stays under its parent; each block is a tree of its own.
    expect(gs[1].rows.map((r) => [r.task.title, r.depth, r.parent])).toEqual([['Mow', 0, null], ['Edge', 1, mow.id], ['Weed', 0, null]])
    // A nested sub-project open under a folded one shows nothing.
    expect(outline(groups(['beds']))).toEqual(['sub-projects', 'sub-project:garden', 'sub-project:kitchen', 'all:Paint'])
    // Its rows keep their own sections for a drop beside them.
    expect([...sectionOfRows(false, [], gs)].filter(([id]) => id !== paint.id)).toEqual([[mow.id, ''], [weed.id, 's1'], [mulch.id, '']])
  })

  it('folds everything with the bar, and offers no arrow under a grouping or the columns layout', () => {
    expect(outline(groups(['garden'], { collapsed: new Set([subProjectsFoldedKey('home'), inlineOpenKey('garden')]) }))).toEqual(['sub-projects', 'all:Paint'])
    const off = groups(['garden'], {}, { offered: false })
    expect(outline(off)).toEqual(['sub-projects', 'sub-project:garden', 'sub-project:kitchen', 'all:Paint'])
    expect(off[1].openKey).toBeUndefined()
    // None for a leaf project.
    expect(groups([], {}, { children: [] }).some((g) => g.key === 'sub-projects')).toBe(false)
  })

  it("applies the view's sort inside a block and shows only the tasks it is given (the view's filters)", () => {
    const display = { groupBy: 'none', sortBy: 'title', sortDir: 'desc', rowLayout: 'line' } as ListDisplay
    expect(titles(groups(['garden'], { display })[1])).toEqual(['Weed', 'Mow', 'Edge'])
    expect(titles(groups(['garden'], {}, { tasks: new Map([['garden', [weed]]]) })[1])).toEqual(['Weed'])
  })
})

describe('hideEmptySections (hide-empty-sections)', () => {
  const sec = (id: string, created = 1, archived = false) => ({ id, name: id, project_id: 'p', position: 1, created_at: created, ...(archived ? { archived_at: 5 } : {}) } as unknown as Section)
  const tk = (id: string) => ({ id, title: id, project_id: 'p', parent_id: null, completed_at: null } as unknown as Task)
  const g = (s: Section | null, rows: Task[] = [], count = rows.length): ListGroup => ({ key: `section:${s?.id ?? ''}`, heading: s?.name ?? null, section: s, count, rows: rows.map((x) => flatRow(x)) })
  const opts = { projectId: 'p', open: false, done: new Map<string, Task[]>(), keep: () => false }
  it('hides sections with nothing in them and adds one line after the last section', () => {
    const out = hideEmptySections([g(sec('Fruit'), [tk('a')]), g(sec('Bakery')), g(sec('Dairy'), [tk('b')]), g(sec('Frozen'))], opts)
    expect(out.map((x) => [x.key, !!x.hiddenEmpty])).toEqual([['section:Fruit', false], ['section:Bakery', true], ['section:Dairy', false], ['section:Frozen', true], ['empty-sections', false]])
    expect(out[4]).toMatchObject({ heading: '2 empty sections', folded: true, openKey: 'project:p:empty-sections:open' })
  })
  it('keeps a collapsed section with tasks, one with a Later, one with completed tasks, an archived one and a kept one', () => {
    const later: ListGroup = { key: 'later:Later', heading: 'Later', laterOf: 'Later', count: 1, folded: true, rows: [] }
    const groups = [g(sec('Closed'), [], 3), g(sec('Later')), later, g(sec('Done')), g(sec('Old', 1, true)), g(sec('New', 9))]
    const out = hideEmptySections(groups, { ...opts, done: new Map([['Done', [tk('d')]]]), keep: (s) => s.created_at >= 9 })
    expect(out).toBe(groups)
  })
  it('open: every section stays, and the line can fold them away', () => {
    const groups = [g(sec('Fruit'), [tk('a')]), g(sec('Bakery'))]
    const out = hideEmptySections(groups, { ...opts, open: true })
    expect(out.filter((x) => x.hiddenEmpty)).toEqual([])
    expect(out.at(-1)).toMatchObject({ key: 'empty-sections', folded: false })
  })
})

// A project with its sub-projects, grouped by project (GitHub issue #4064).
describe('grouped by project with sub-projects', () => {
  const projects = [project('home', 1), project('garden', 2, { parent_id: 'home' }), project('beds', 1, { parent_id: 'garden' }), project('kitchen', 1, { parent_id: 'home' })]
  const mow = task({ title: 'Mow', project_id: 'garden', position: 1 })
  const edge = task({ title: 'Edge', project_id: 'garden', parent_id: mow.id })
  const mulch = task({ title: 'Mulch', project_id: 'beds' })
  const tile = task({ title: 'Tile', project_id: 'kitchen' })
  const paint = task({ title: 'Paint', project_id: 'home' })
  const all = [mulch, tile, edge, mow, paint]
  const groups = (subProjects: boolean) => listGroups(input({
    view: 'project', projectId: 'home', tasks: all, tree: buildTaskTree(all), projects,
    display: { ...defaultListDisplay('project'), groupBy: 'project', subProjects },
  }))

  it("lists the project's own tasks first, then each sub-project in sidebar order, named below the project", () => {
    const gs = groups(true)
    expect(gs.map((g) => [g.heading, titles(g).join(',')])).toEqual([['HOME', 'Paint'], ['KITCHEN', 'Tile'], ['GARDEN', 'Mow,Edge'], ['GARDEN › BEDS', 'Mulch']])
    expect(gs[1]).toMatchObject({ key: 'project:kitchen', project: 'kitchen', count: 1 })
  })

  it('reads as the sections while sub-projects are not included', () => {
    expect(groups(false).some((g) => g.key.startsWith('project:'))).toBe(false)
  })
})
