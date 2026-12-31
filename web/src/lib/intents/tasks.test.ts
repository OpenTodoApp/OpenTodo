// The `task` and `undo` intents (native-today-android task 1.3) against a real local
// database: each action writes what the web row writes, a repeating task moves on, a
// gone task or a locked account is refused, an answer while offline says queued, and
// the answer's token undoes it.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../db'
import { quickScheduleUndoable } from '../../app/undoable'
import { publishEncryption } from '../e2ee'
import { createTask, deleteTask, resetDeviceId } from '../ops'
import type { Task } from '../types'
import { USER_PREFS_ID } from '../userPrefs'
import { runTaskIntent, runUndo, type IntentContext } from './tasks'

const asked = vi.hoisted(() => ({ page: vi.fn(), section: vi.fn() }))
vi.mock('../surfaceRequests', () => ({ requestPageMenu: asked.page, requestSection: asked.section }))

const TODAY = '2026-10-30'
let n = 0
const sheets: unknown[][] = []
const ctx = (order: readonly Task[] = []): IntentContext => ({
  tasks: () => all,
  dayOrder: () => order,
  quickSchedule: quickScheduleUndoable,
  reorder: async (...a) => { reorders.push(a); return a[0] === '/inbox' ? { entry: null, label: 'Moved' } : null },
  step: async (...a) => { steps.push(a); return a[2] === -1 ? { entry: null, label: 'Order changed' } : null },
  rowMenu: (id) => void menus.push(id),
  openSheet: (...a) => void sheets.push(a),
  fold: (...a) => { folds.push(a); return a[1] !== 'gone' },
  foldRow: (...a) => void rowFolds.push(a),
  layout: (...a) => { layouts.push(a); return a[1] !== 'gone' },
})
const rowFolds: unknown[][] = []
const reorders: unknown[][] = []
const steps: unknown[][] = []
const menus: string[] = []
const layouts: unknown[][] = []
const folds: unknown[][] = []
let all: Task[] = []
const refresh = async () => { all = await db.tasks.toArray() }
const task = (id: string) => db.tasks.get(id) as Promise<Task>

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 30, 9, 0))
  useDatabase(`task-intents-${Date.now()}-${n++}`)
  resetDeviceId()
  sheets.length = 0
  folds.length = 0
  rowFolds.length = 0
  reorders.length = 0
  steps.length = 0
  menus.length = 0
  layouts.length = 0
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  publishEncryption({ enabled: false, unlocked: false })
})

describe('the task intent', () => {
  it('uses the row schedule rules for quick swipes, preserves the time and undoes the change', async () => {
    const id = await createTask({ title: 'Call Ada', due: { date: TODAY, time: '10:30' } })
    await refresh()
    const result = await runTaskIntent({ action: 'swipe-tomorrow', ids: [id] }, ctx())
    expect(result).toMatchObject({ status: 'applied', undo: expect.any(String) })
    expect((await task(id)).due).toMatchObject({ date: '2026-10-31', time: '10:30' })
    if ('undo' in result && result.undo) await runUndo({ token: result.undo })
    expect((await task(id)).due).toMatchObject({ date: TODAY, time: '10:30' })
  })

  it('opens the configured editor or picker for just one live row', async () => {
    const id = await createTask({ title: 'Call Ada' })
    await refresh()
    for (const sheet of ['edit-title', 'priority', 'labels'] as const) {
      expect(await runTaskIntent({ action: 'sheet', ids: [id], sheet }, ctx())).toEqual({ status: 'applied' })
      expect(sheets.at(-1)).toEqual([sheet, [id], undefined])
      expect(await runTaskIntent({ action: 'sheet', ids: ['gone'], sheet }, ctx())).toMatchObject({ error: 'not-found' })
    }
    expect(sheets).toHaveLength(3)
    expect(await runTaskIntent({ action: 'duplicate', ids: [id, 'gone'] }, ctx())).toMatchObject({ error: 'invalid' })
    expect(await runTaskIntent({ action: 'duplicate', ids: [id] }, ctx())).toEqual({ status: 'applied' })
    expect(await db.tasks.count()).toBe(2)
  })

  it('rejects stale swipe actions after the task becomes read-only', async () => {
    const id = await createTask({ title: 'Call Ada', project_id: 'p' })
    await refresh()
    await db.memberships.put({ projectId: 'p', role: 'viewer', ownerId: 'someone', members: [] })
    for (const action of ['duplicate', 'swipe-today', 'complete', 'delete', 'sheet']) {
      expect(await runTaskIntent({ action, ids: [id], sheet: 'priority' }, ctx())).toMatchObject({ error: 'forbidden' })
    }
    expect(sheets).toHaveLength(0)
    expect(await db.tasks.count()).toBe(1)
    expect((await task(id)).deleted_at).toBeFalsy()
  })

  it('completes, and the answer undoes it', async () => {
    const id = await createTask({ title: 'Call Ada', due: { date: TODAY } })
    await refresh()
    const r = await runTaskIntent({ action: 'complete', ids: [id] }, ctx())
    expect(r).toMatchObject({ status: 'applied' })
    expect((await task(id)).completed_at).toBeTruthy()
    const token = (r as { undo?: string }).undo!
    expect(token).toBeTruthy()
    expect(await runUndo({ token })).toEqual({ status: 'applied' })
    expect((await task(id)).completed_at).toBeFalsy()
    // Undone already: nothing left to reverse.
    expect(await runUndo({ token })).toEqual({ error: 'not-found' })
  })

  it('moves a repeating task to its next occurrence', async () => {
    const id = await createTask({ title: 'Water plants', due: { date: TODAY }, recurrence: 'every day' })
    await refresh()
    await runTaskIntent({ action: 'complete', ids: [id] }, ctx())
    const after = await task(id)
    expect(after.completed_at).toBeFalsy()
    expect(after.due?.date).toBe('2026-10-31')
  })

  it('reschedules, clears the date, sets the priority and trashes several tasks at once', async () => {
    const a = await createTask({ title: 'A', due: { date: '2026-10-29' } })
    const b = await createTask({ title: 'B', due: { date: '2026-10-29' } })
    await refresh()
    const r = await runTaskIntent({ action: 'reschedule', ids: [a, b], date: TODAY }, ctx())
    expect(r).toMatchObject({ status: 'applied', undo: expect.any(String) })
    expect([(await task(a)).due?.date, (await task(b)).due?.date]).toEqual([TODAY, TODAY])
    await runTaskIntent({ action: 'clear-date', ids: [a] }, ctx())
    expect((await task(a)).due).toBeFalsy()
    await runTaskIntent({ action: 'priority', ids: [a, b], priority: 2 }, ctx())
    expect([(await task(a)).priority, (await task(b)).priority]).toEqual([2, 2])
    await runTaskIntent({ action: 'delete', ids: [a, b] }, ctx())
    expect([(await task(a)).deleted_at, (await task(b)).deleted_at].every(Boolean)).toBe(true)
  })

  it('refuses what it cannot do: a gone task, a locked account, a missing argument', async () => {
    const id = await createTask({ title: 'Gone', due: { date: TODAY } })
    await deleteTask(id)
    await refresh()
    expect(await runTaskIntent({ action: 'complete', ids: [id] }, ctx())).toEqual({ error: 'not-found' })
    expect(await runTaskIntent({ action: 'complete', ids: ['nope'] }, ctx())).toEqual({ error: 'not-found' })
    const live = await createTask({ title: 'Live', due: { date: TODAY } })
    await refresh()
    expect(await runTaskIntent({ action: 'reschedule', ids: [live] }, ctx())).toMatchObject({ error: 'invalid' })
    expect(await runTaskIntent({ action: 'priority', ids: [live], priority: 7 }, ctx())).toMatchObject({ error: 'invalid' })
    expect(await runTaskIntent({ action: 'reorder', ids: [live], before: 'x' }, ctx())).toMatchObject({ error: 'invalid' })
    // An action from a later web app than the one answering.
    expect(await runTaskIntent({ action: 'snooze', ids: [live] }, ctx())).toMatchObject({ error: 'invalid' })
    publishEncryption({ enabled: true, unlocked: false })
    expect(await runTaskIntent({ action: 'complete', ids: [live] }, ctx())).toEqual({ error: 'locked' })
    expect((await task(live)).completed_at).toBeFalsy()
  })

  it('renames one task from the quick sheet, and the answer undoes it (native-task-sheet D2)', async () => {
    const id = await createTask({ title: 'Call Ada', due: { date: TODAY } })
    await refresh()
    const r = await runTaskIntent({ action: 'rename', ids: [id], title: '  Call Ada at 5  ' }, ctx())
    expect(r).toMatchObject({ status: 'applied', undo: expect.any(String) })
    expect((await task(id)).title).toBe('Call Ada at 5')
    expect(await runUndo({ token: (r as { undo: string }).undo })).toEqual({ status: 'applied' })
    expect((await task(id)).title).toBe('Call Ada')
    expect(await runTaskIntent({ action: 'rename', ids: [id], title: '   ' }, ctx())).toMatchObject({ error: 'invalid' })
    const other = await createTask({ title: 'Other' })
    await refresh()
    expect(await runTaskIntent({ action: 'rename', ids: [id, other], title: 'Both' }, ctx())).toMatchObject({ error: 'invalid' })
  })

  it('sets and stops a task\u2019s repeat from the task page, and the answer undoes it (native-repeat D2)', async () => {
    const id = await createTask({ title: 'Water the plants', due: { date: TODAY } })
    await refresh()
    const r = await runTaskIntent({ action: 'repeat', ids: [id], rule: 'every day' }, ctx())
    expect(r).toMatchObject({ status: 'applied', undo: expect.any(String) })
    expect((await task(id)).recurrence).toBe('every day')
    expect(await runUndo({ token: (r as { undo: string }).undo })).toEqual({ status: 'applied' })
    expect((await task(id)).recurrence ?? null).toBeNull()
    await runTaskIntent({ action: 'repeat', ids: [id], rule: 'every weekday' }, ctx())
    expect((await task(id)).recurrence).toBeTruthy()
    expect(await runTaskIntent({ action: 'repeat', ids: [id] }, ctx())).toMatchObject({ status: 'applied' })
    expect((await task(id)).recurrence ?? null).toBeNull()
    expect(await runTaskIntent({ action: 'repeat', ids: [id], rule: 'whenever I feel like it' }, ctx())).toMatchObject({ error: 'invalid' })
    const other = await createTask({ title: 'Other' })
    await refresh()
    expect(await runTaskIntent({ action: 'repeat', ids: [id, other], rule: 'every day' }, ctx())).toMatchObject({ error: 'invalid' })
  })

  it('adds a preset reminder and deletes it from the task page (native-reminders D2)', async () => {
    const id = await createTask({ title: 'Dentist', due: { date: TODAY, time: '15:00' } })
    await refresh()
    expect(await runTaskIntent({ action: 'remind', ids: [id], offset: -60 }, ctx())).toMatchObject({ status: 'applied' })
    const [r] = await db.reminders.where('task_id').equals(id).toArray()
    expect(r).toMatchObject({ kind: 'relative', offset_minutes: -60, deleted_at: null })
    expect(await runTaskIntent({ action: 'unremind', ids: [id], reminder: r.id }, ctx())).toMatchObject({ status: 'applied' })
    expect((await db.reminders.get(r.id))?.deleted_at).toBeTruthy()
    expect(await runTaskIntent({ action: 'unremind', ids: [id], reminder: r.id }, ctx())).toMatchObject({ error: 'not-found' })
    expect(await runTaskIntent({ action: 'remind', ids: [id] }, ctx())).toMatchObject({ error: 'invalid' })
    const other = await createTask({ title: 'Other' })
    await refresh()
    await runTaskIntent({ action: 'remind', ids: [other], offset: 0 }, ctx())
    const [o] = await db.reminders.where('task_id').equals(other).toArray()
    expect(await runTaskIntent({ action: 'unremind', ids: [id], reminder: o.id }, ctx())).toMatchObject({ error: 'not-found' })
  })

  it('answers queued while offline, the write waiting in the outbox', async () => {
    const id = await createTask({ title: 'Offline', due: { date: TODAY } })
    await refresh()
    vi.stubGlobal('navigator', { ...navigator, onLine: false })
    const before = await db.outbox.count()
    expect(await runTaskIntent({ action: 'complete', ids: [id] }, ctx())).toMatchObject({ status: 'queued' })
    expect(await db.outbox.count()).toBeGreaterThan(before)
  })

  it('reorders among the day order, and opens a sheet', async () => {
    const a = await createTask({ title: 'A', due: { date: TODAY } })
    const b = await createTask({ title: 'B', due: { date: TODAY } })
    await refresh()
    const order = [await task(a), await task(b)]
    const r = await runTaskIntent({ action: 'reorder', ids: [b], before: a }, ctx(order))
    expect(r).toMatchObject({ status: 'applied' })
    const prefs = await db.userPrefs.toArray()
    expect(JSON.stringify(prefs)).toContain(b)

    expect(await runTaskIntent({ action: 'sheet', ids: [a], sheet: 'date' }, ctx())).toEqual({ status: 'applied' })
    expect(await runTaskIntent({ action: 'sheet', ids: [], sheet: 'select', view: 'today' }, ctx())).toEqual({ status: 'applied' })
    expect(sheets).toEqual([['date', [a], undefined], ['select', [], 'today']])
  })

  it('reorders a list\u2019s row through the list its route names (native-list-reorder)', async () => {
    const a = await createTask({ title: 'A' })
    const b = await createTask({ title: 'B' })
    await refresh()
    expect(await runTaskIntent({ action: 'reorder', ids: [b], section: '', route: '/inbox', after: a }, ctx())).toEqual({ status: 'applied', message: 'Moved' })
    expect(await runTaskIntent({ action: 'reorder', ids: [b], section: '', route: '/label/x', before: a }, ctx())).toMatchObject({ error: 'invalid' })
    expect(await runTaskIntent({ action: 'reorder', ids: [b], route: '/inbox' }, ctx())).toMatchObject({ error: 'invalid' })
    expect(reorders).toEqual([['/inbox', b, undefined, a, ''], ['/label/x', b, a, undefined, '']])
  })

  it('moves a row into another group of a list or of Today (native-list-move)', async () => {
    const a = await createTask({ title: 'A' })
    await refresh()
    // Alone in a section of the Inbox: the section is the drop.
    await runTaskIntent({ action: 'reorder', ids: [a], section: 'later', route: '/inbox' }, ctx())
    expect(reorders).toEqual([['/inbox', a, undefined, undefined, 'later']])
    const moves: unknown[][] = []
    const today = { ...ctx(), todayMove: async (...m: unknown[]) => { moves.push(m); return m[1] === 'evening' ? { entry: null, label: 'Moved to Evening' } : m[1] === 'gone' ? null : undefined } }
    expect(await runTaskIntent({ action: 'reorder', ids: [a], section: 'evening' }, today)).toEqual({ status: 'applied', message: 'Moved to Evening' })
    expect(await runTaskIntent({ action: 'reorder', ids: [a], section: 'gone' }, today)).toMatchObject({ error: 'invalid' })
    expect(moves).toEqual([[a, 'evening', undefined, undefined], [a, 'gone', undefined, undefined]])
  })

  it('carries ticked rows together through the list its route names, and nowhere else (native-list-select)', async () => {
    const a = await createTask({ title: 'A' })
    const b = await createTask({ title: 'B' })
    const c = await createTask({ title: 'C' })
    await refresh()
    const gathers: unknown[][] = []
    const lists = { ...ctx(), gather: async (...g: unknown[]) => { gathers.push(g); return g[4] === 'gone' ? null : { entry: null, label: '2 tasks moved' } } }
    expect(await runTaskIntent({ action: 'reorder', ids: [a, b], section: 'later', route: '/inbox', after: c }, lists)).toEqual({ status: 'applied', message: '2 tasks moved' })
    expect(await runTaskIntent({ action: 'reorder', ids: [a, b], section: 'gone', route: '/inbox' }, lists)).toMatchObject({ error: 'invalid' })
    // Today drags no ticked rows together, and a drop needs a place.
    expect(await runTaskIntent({ action: 'reorder', ids: [a, b], section: 'evening' }, lists)).toMatchObject({ error: 'invalid' })
    expect(await runTaskIntent({ action: 'reorder', ids: [a, b], route: '/inbox' }, lists)).toMatchObject({ error: 'invalid' })
    expect(gathers).toEqual([['/inbox', [a, b], undefined, c, 'later'], ['/inbox', [a, b], undefined, undefined, 'gone']])
    // More actions: the web selection with the ticks.
    expect(await runTaskIntent({ action: 'sheet', ids: [a, b], sheet: 'select', view: 'inbox' }, ctx())).toEqual({ status: 'applied' })
    expect(sheets).toEqual([['select', [a, b], 'inbox']])
  })

  it('steps a row and opens its web menu (native-row-menu)', async () => {
    const a = await createTask({ title: 'A', due: { date: TODAY } })
    await refresh()
    expect(await runTaskIntent({ action: 'move-up', ids: [a], route: '/upcoming' }, ctx())).toEqual({ status: 'applied', message: 'Order changed' })
    expect(await runTaskIntent({ action: 'move-down', ids: [a] }, ctx())).toMatchObject({ error: 'invalid' })
    expect(steps).toEqual([['/upcoming', a, -1], [undefined, a, 1]])
    expect(await runTaskIntent({ action: 'row-menu', ids: [a] }, ctx())).toEqual({ status: 'applied' })
    expect(menus).toEqual([a])
  })

  it('folds a list section through the list, and opens the project picker', async () => {
    const id = await createTask({ title: 'Call Ada' })
    await refresh()
    expect(await runTaskIntent({ action: 'fold', ids: [], section: 'later', open: false, route: '/project/p1' }, ctx())).toEqual({ status: 'applied' })
    expect(await runTaskIntent({ action: 'fold', ids: [], section: 'earlier', open: true }, ctx())).toEqual({ status: 'applied' })
    expect(folds).toEqual([['/project/p1', 'later', false], [undefined, 'earlier', true]])
    expect(await runTaskIntent({ action: 'fold', ids: [], section: 'gone', open: true, route: '/' }, ctx())).toEqual({ error: 'not-found' })
    expect(await runTaskIntent({ action: 'fold', ids: [], section: 'later' }, ctx())).toMatchObject({ error: 'invalid' })
    expect(await runTaskIntent({ action: 'sheet', ids: [id], sheet: 'move' }, ctx())).toEqual({ status: 'applied' })
    expect(sheets).toEqual([['move', [id], undefined]])
  })

  it('folds a row\'s subtasks and saves a project\'s layout (native-lists-polish D2, D5)', async () => {
    const id = await createTask({ title: 'Plan the trip' })
    await refresh()
    expect(await runTaskIntent({ action: 'fold-row', ids: [id], open: false }, ctx())).toEqual({ status: 'applied' })
    expect(rowFolds).toEqual([[id, false]])
    expect(await runTaskIntent({ action: 'fold-row', ids: [id] }, ctx())).toMatchObject({ error: 'invalid' })
    expect(await runTaskIntent({ action: 'fold-row', ids: ['gone'], open: true }, ctx())).toEqual({ error: 'not-found' })
    expect(await runTaskIntent({ action: 'layout', ids: [], layout: 'board', route: '/project/p1' }, ctx())).toEqual({ status: 'applied' })
    expect(layouts).toEqual([['/project/p1', 'board']])
    expect(await runTaskIntent({ action: 'layout', ids: [], layout: 'gone', route: '/project/p1' }, ctx())).toMatchObject({ error: 'invalid' })
    expect(await runTaskIntent({ action: 'layout', ids: [] }, ctx())).toMatchObject({ error: 'invalid' })
  })

  it('shows or hides the calendar events of Today and Upcoming (today-agenda, #2849)', async () => {
    expect(await runTaskIntent({ action: 'events', ids: [], view: 'today', open: true }, ctx())).toEqual({ status: 'applied' })
    expect(await runTaskIntent({ action: 'events', ids: [], view: 'upcoming', open: false }, ctx())).toEqual({ status: 'applied' })
    const prefs = await db.userPrefs.get(USER_PREFS_ID)
    expect(prefs).toMatchObject({ today_events: 'shown', upcoming_events: 'hidden' })
    expect(await runTaskIntent({ action: 'events', ids: [], view: 'inbox', open: true }, ctx())).toMatchObject({ error: 'invalid' })
    expect(await runTaskIntent({ action: 'events', ids: [], view: 'today' }, ctx())).toMatchObject({ error: 'invalid' })
  })

  it('asks the web list for its menu, a section\'s menu or a new section (native-list-menus)', async () => {
    expect(await runTaskIntent({ action: 'menu', ids: [] }, ctx())).toEqual({ status: 'applied' })
    expect(asked.page).toHaveBeenCalledTimes(1)
    expect(await runTaskIntent({ action: 'section-menu', ids: [], section: 's1' }, ctx())).toEqual({ status: 'applied' })
    expect(await runTaskIntent({ action: 'add-section', ids: [], section: 'p1' }, ctx())).toEqual({ status: 'applied' })
    expect(asked.section.mock.calls).toEqual([['s1', 'menu'], ['p1', 'add']])
    expect(await runTaskIntent({ action: 'section-menu', ids: [] }, ctx())).toMatchObject({ error: 'invalid' })
  })

  it('writes the notes, adds a subtask and opens the web page from the native task page (native-task-page D2)', async () => {
    const id = await createTask({ title: 'Get quotes', description: 'Ask Marco.' })
    await refresh()
    const r = await runTaskIntent({ action: 'notes', ids: [id], notes: 'Ask Marco and Ada.' }, ctx())
    expect(r).toMatchObject({ status: 'applied', undo: expect.any(String) })
    expect((await task(id)).description).toBe('Ask Marco and Ada.')
    expect(await runUndo({ token: (r as { undo: string }).undo })).toEqual({ status: 'applied' })
    expect((await task(id)).description).toBe('Ask Marco.')
    expect(await runTaskIntent({ action: 'notes', ids: [id] }, ctx())).toMatchObject({ error: 'invalid' })
    expect(await runTaskIntent({ action: 'add-subtask', ids: [id], title: '  Call Ada ' }, ctx())).toEqual({ status: 'applied' })
    const subs = (await db.tasks.toArray()).filter((t) => t.parent_id === id)
    expect(subs.map((t) => t.title)).toEqual(['Call Ada'])
    expect(await runTaskIntent({ action: 'add-subtask', ids: [id], title: ' ' }, ctx())).toMatchObject({ error: 'invalid' })
    const opened: string[] = []
    expect(await runTaskIntent({ action: 'page', ids: [], route: `/task/${id}` }, { ...ctx(), openPage: (p) => void opened.push(p) })).toEqual({ status: 'applied' })
    expect(opened).toEqual([`/task/${id}`])
    expect(await runTaskIntent({ action: 'page', ids: [] }, { ...ctx(), openPage: (p) => void opened.push(p) })).toMatchObject({ error: 'invalid' })
    expect(await runTaskIntent({ action: 'page', ids: [], route: '/today' }, ctx())).toMatchObject({ error: 'invalid' })
  })
})
