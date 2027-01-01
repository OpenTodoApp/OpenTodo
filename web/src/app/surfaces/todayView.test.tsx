// @vitest-environment happy-dom
// The `today` view against the Today the web app draws (native-today-android task 1.2): a
// seeded day gives the same groups, in the same order, with the same rows; each row's facts
// carry the phone row's words and tones; a locked account gives the title alone.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDatabase } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { publishEncryption } from '../../lib/e2ee'
import { createLabel } from '../../lib/labels'
import { completeTask, createProject, createTask, resetDeviceId } from '../../lib/ops'
import { setListDisplay } from '../../lib/listDisplay'
import { mockFetch, noPublicLinks, render, waitFor } from '../../ui/test-utils'
import type { ShellListView } from '../../generated/bridge'
import { swipeSettings, defaults } from '../swipeSettings'
import { resetPanel } from '../panel'
import { TaskListView } from '../TaskListView'
import { useTodayView } from './useTodayView'
import { EVENT_CARDS, todayView, type TodayInput } from './todayView'
import type { Task } from '../../lib/types'

const TODAY = '2026-10-30'
const YESTERDAY = '2026-10-29'
let n = 0
let seen: ShellListView | null = null

function Probe() {
  seen = useTodayView(Date.now()).view
  return null
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 30, 8, 0))
  useDatabase(`today-view-${Date.now()}-${n++}`)
  resetDeviceId()
  mockFetch(noPublicLinks)
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'MD', hour12: false, weekStart: 1 })
  seen = null
})
const mounted: { unmount: () => Promise<void> }[] = []
afterEach(async () => {
  for (const r of mounted.splice(0)) await r.unmount()
  vi.useRealTimers()
  resetPanel()
  publishEncryption({ enabled: false, unlocked: false })
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
})

const step = () => vi.setSystemTime(new Date(Date.now() + 1))
const groupsOnScreen = () => [...document.querySelectorAll<HTMLElement>('[data-group]')]
  .map((g) => ({ id: g.dataset.group!, titles: [...g.querySelectorAll<HTMLElement>('[data-task-id] [data-row-title]')].map((e) => e.textContent!.trim()) }))

async function seed() {
  const work = await createProject({ name: 'Work', color: 'blue' }); step()
  const home = await createLabel({ name: 'Home' }); step()
  const ids = {
    rent: await createTask({ title: 'Pay rent', due: { date: YESTERDAY } }),
    call: await createTask({ title: 'Call Ada', due: { date: TODAY, time: '09:30' } }),
    report: await createTask({ title: 'Write report', due: { date: TODAY }, project_id: work, labels: [home], priority: 1 }),
    plants: await createTask({ title: 'Water plants', due: { date: TODAY }, recurrence: 'every day' }),
    parent: await createTask({ title: 'Plan trip', due: { date: TODAY } }),
    done: await createTask({ title: 'Morning run', due: { date: TODAY } }),
  }
  step()
  const sub = await createTask({ title: 'Book flights', parent_id: ids.parent }); step()
  await createTask({ title: 'Book hotel', parent_id: ids.parent }); step()
  await completeTask(sub)
  await completeTask(ids.done)
  return ids
}

async function open() {
  const r = await render(<><TaskListView route={{ view: 'today' }} /><Probe /></>)
  mounted.push(r)
}

describe('the today view', () => {
  it('keeps Today native when both swipes are turned off and on again', async () => {
    const { call } = await seed()
    await open()
    const row = () => seen?.sections.flatMap(s => s.rows).find(r => r.id === call)
    await waitFor(() => !!row(), 'native Today row')
    try {
      swipeSettings.set({ left: [], right: [] })
      await waitFor(() => !!row()?.swipeRight, 'disabled gestures')
      expect(seen?.view).toBe('today')
      expect(seen?.native).not.toBe(false)
      expect(row()?.swipeLeft).toEqual({ more: [] })
      expect(row()?.swipeRight).toEqual({ more: [] })
      swipeSettings.set({ left: ['today'], right: ['tomorrow'] })
      await waitFor(() => row()?.swipeRight?.primary?.action === 'swipe-tomorrow', 'new primary')
      expect(row()?.swipeLeft?.primary?.action).toBe('swipe-today')
    } finally {
      swipeSettings.set(defaults)
    }
  })

  it('holds the groups and rows the web Today draws, with the phone row facts', async () => {
    const ids = await seed()
    await open()
    await waitFor(() => !!seen && groupsOnScreen().some((g) => g.titles.includes('Call Ada')), 'the view and the list')
    const view = seen!
    const drawn = groupsOnScreen().filter((g) => g.titles.length > 0)
    const sent = view.sections.filter((s) => !s.folded && s.rows.length > 0).map((s) => ({ id: s.id, titles: s.rows.map((r) => r.title) }))
    expect(sent).toEqual(drawn)

    const row = (id: string) => view.sections.flatMap((s) => s.rows).find((r) => r.id === id)!
    const fact = (id: string, kind: string) => row(id).facts.find((f) => f.kind === kind)
    expect(row(ids.call).facts.map((f) => f.text)).toContain('09:30')
    expect(row(ids.rent).facts.find((f) => f.tone === 'danger')).toBeTruthy()
    expect(fact(ids.report, 'project')).toMatchObject({ text: 'Work' })
    expect(fact(ids.report, 'project')!.color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(row(ids.report).facts.map((f) => f.text)).toContain('Home')
    expect(row(ids.report).priority).toBe(1)
    expect(row(ids.parent).facts.map((f) => f.text)).toContain('1/2')
    expect(row(ids.report).route).toBe(`/task/${ids.report}`)
    expect(row(ids.report).a11y).toContain('Write report')

    // The swipes' actions lead; a done task reopens.
    expect(row(ids.call).actions.slice(0, 2).map((a) => a.id)).toEqual(['complete', 'schedule'])
    expect(row(ids.call).actions[0].task).toEqual({ action: 'complete', ids: [ids.call] })
    // The web row menu's quick dates, Reorder where the group takes it, Duplicate and More actions (native-row-menu).
    const menu = row(ids.call).actions.map((a) => a.id)
    expect(menu).toEqual(expect.arrayContaining(['tomorrow', 'move-up', 'move-down', 'move', 'more', 'delete']))
    expect(menu.length).toBeLessThanOrEqual(12)
    expect(menu).not.toContain('today')
    expect(row(ids.call).actions.find((a) => a.id === 'more')!.task).toEqual({ action: 'row-menu', ids: [ids.call] })
    // A task done today leaves the list, as on the web, and counts in Done today, as the phone's glance counts it.
    expect(view.sections.flatMap((s) => s.rows).some((r) => r.id === ids.done)).toBe(false)
    expect(view.tiles.find((t) => t.kind === 'done')).toMatchObject({ done: 2, section: 'done' }) // the run and the subtask
    expect(row(ids.call).actions.filter((a) => a.id.startsWith('priority:'))).toHaveLength(3)

    const earlier = view.sections.find((s) => s.id === 'earlier')!
    expect(earlier.tone).toBe('danger')
    expect(earlier.actions![0].task).toEqual({ action: 'reschedule', ids: [ids.rent], date: TODAY })
    expect(view.tiles.map((t) => t.kind)).toEqual(['next', 'done', 'late'])
    expect(view.cards.at(-1)).toMatchObject({ kind: 'close-day', end: true })
    expect(view.empty).toBeUndefined()
    expect(view.locked).toBe(false)
  })

  it('gives a nested Today parent its fold when Nest subtasks is on (nest-subtasks-more-views)', async () => {
    const ids = await seed()
    await setListDisplay({ kind: 'today' }, { subtasks: true })
    await open()
    await waitFor(() => !!seen && seen.sections.some((s) => s.rows.some((r) => r.id === ids.parent && r.fold)), 'the nested parent')
    const rows = seen!.sections.flatMap((s) => s.rows)
    expect(rows.find((r) => r.id === ids.parent)?.fold).toEqual({ open: true, collapse: 'Collapse subtasks', expand: 'Expand subtasks' })
    // The open undated direct subtask is a contextual leaf, indented under its parent.
    expect(rows.find((r) => r.title === 'Book hotel')).toMatchObject({ depth: 1, contextual: true })
  })

  it('says the day is empty, and carries the title alone while locked', async () => {
    await open()
    await waitFor(() => !!seen, 'the view')
    expect(seen!.sections.every((s) => s.rows.length === 0)).toBe(true)
    expect(seen!.tiles).toEqual([])

    publishEncryption({ enabled: true, unlocked: false })
    await waitFor(() => seen?.locked === true, 'locked')
    expect(seen).toMatchObject({ view: 'today', menu: [], tiles: [], cards: [], sections: [], locked: true })
  })

  it('places the events after the briefing, offers Log a win on Done today, and leaves out what the phone leaves out', () => {
    const done = { task: { id: 'd', title: 'Ran', priority: 4, labels: [], completed_at: 1, due: { date: TODAY } } as unknown as Task, depth: 0, parent: null, hasChildren: false, collapsed: false, breadcrumb: null }
    const input: TodayInput = {
      title: 'Today', groups: [{ key: 'today', heading: null, rows: [] }, { key: 'done', heading: 'Done today', rows: [done] }], today: TODAY,
      projectMap: new Map(), labelMap: new Map(), progress: new Map(), collapsedGroups: new Set(), reorderable: () => false,
      glance: { done: 1, total: 1, next: null, late: 0, open: 0 }, formatTime: (x) => x,
      briefing: { mode: 'done', tomorrow: { count: 0, first: null } }, habits: true, locked: false,
      events: Array.from({ length: 9 }, (_, i) => ({ id: `e${i}`, title: `Event ${i}`, when: i ? '09:00–10:00' : 'All day' })),
    }
    const v = todayView(input)
    expect(v.cards.map((c) => c.kind)).toEqual(['briefing', ...Array(EVENT_CARDS).fill('event'), 'habits', 'close-day'])
    // Close the day belongs to Reviews: off in the workspace, no card (workspaces "A feature that is off is hidden").
    expect(todayView({ ...input, closeDay: false }).cards.map((c) => c.kind)).toEqual(['briefing', ...Array(EVENT_CARDS).fill('event'), 'habits'])
    expect(v.cards[1]).toEqual({ kind: 'event', title: 'Event 0', summary: 'All day' })
    expect(v.sections.find((x) => x.id === 'done')!.actions).toEqual([{ id: 'win', label: 'Log a win', icon: 'plus', task: { action: 'sheet', ids: [], sheet: 'win' } }])
    expect(v.sections.find((x) => x.id === 'done')!.rows[0].actions.map((a) => a.id)).toEqual(['complete', 'more', 'delete'])
    // The briefing says the day is done: no empty line, and no Up next with nothing open.
    expect(v.empty).toBeUndefined()
    expect(v.tiles.map((x) => x.kind)).toEqual(['done'])
    // Tiles hidden on this device (phone-today-tiles-option D1): none, the rest unchanged.
    expect(todayView({ ...input, glance: null }).tiles).toEqual([])
    expect(todayView({ ...input, briefing: null, groups: [{ key: 'today', heading: null, rows: [] }] }).empty).toEqual({ title: 'Nothing due today.' })
  })

  it('counts the kept habits on the Habits card, and leaves it out with none to keep, as the phone row does (calm-mobile)', () => {
    const input: TodayInput = {
      title: 'Today', groups: [{ key: 'today', heading: null, rows: [] }], today: TODAY,
      projectMap: new Map(), labelMap: new Map(), progress: new Map(), collapsedGroups: new Set(), reorderable: () => false,
      glance: null, formatTime: (x) => x, briefing: null, habits: true, locked: false,
    }
    expect(todayView({ ...input, habitsKept: { done: 1, total: 3 } }).cards[0]).toEqual({ kind: 'habits', title: 'Habits', summary: '1 of 3', route: '/habits' })
    expect(todayView({ ...input, habitsKept: { done: 0, total: 0 } }).cards.map((c) => c.kind)).toEqual(['close-day'])
    // Habits still to keep are due today, so an otherwise empty Today does not say
    // nothing is due (#3891); once every habit is kept, the empty line is true again.
    expect(todayView({ ...input, habitsKept: { done: 0, total: 2 } }).empty).toBeUndefined()
    expect(todayView({ ...input, habitsKept: { done: 2, total: 2 } }).empty).toEqual({ title: 'Nothing due today.' })
  })

  it('moves the Habits card to the end, above Close the day, once every habit is kept (habits-kept-below, #3422)', () => {
    const input: TodayInput = {
      title: 'Today', groups: [{ key: 'today', heading: null, rows: [] }], today: TODAY,
      projectMap: new Map(), labelMap: new Map(), progress: new Map(), collapsedGroups: new Set(), reorderable: () => false,
      glance: null, formatTime: (x) => x, briefing: null, habits: true, locked: false,
    }
    expect(todayView({ ...input, habitsKept: { done: 2, total: 2 } }).cards).toEqual([
      { kind: 'habits', title: 'Habits', summary: '2 of 2', end: true, route: '/habits' },
      { kind: 'close-day', title: 'Close the day', end: true, route: '/review/close' },
    ])
    expect(todayView({ ...input, habitsKept: { done: 1, total: 2 } }).cards[0].end).toBeUndefined()
  })

  it('offers Show calendar events in the menu while the web menu does (today-agenda, #2849)', () => {
    const input: TodayInput = {
      title: 'Today', groups: [{ key: 'today', heading: null, rows: [] }], today: TODAY,
      projectMap: new Map(), labelMap: new Map(), progress: new Map(), collapsedGroups: new Set(), reorderable: () => false,
      glance: { done: 0, total: 0, next: null, late: 0, open: 0 }, formatTime: (x) => x, briefing: null, habits: false, locked: false,
    }
    // Display options and the web Today's whole menu last (native-list-menus D1).
    expect(todayView(input).menu.map((a) => a.id)).toEqual(['select', 'display', 'more'])
    expect(todayView(input).menu[1].task).toEqual({ action: 'sheet', ids: [], sheet: 'display', view: 'today' })
    expect(todayView({ ...input, eventsShown: false }).menu[2]).toEqual({ id: 'events', label: 'Show calendar events', icon: 'calendar-range', task: { action: 'events', ids: [], view: 'today', open: true } })
    expect(todayView({ ...input, eventsShown: true }).menu[2]).toMatchObject({ label: 'Hide calendar events', task: { open: false } })
    // A shell that selects on the native screen gets the selection's words (native-list-select).
    expect(todayView(input).select).toBeUndefined()
    expect(todayView({ ...input, select: true }).select).toMatchObject({ title: '{count} selected', done: 'Done', actions: [{ id: 'complete' }, { id: 'more', task: { sheet: 'select', view: 'today' } }, { id: 'delete' }] })
  })
})
