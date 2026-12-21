// @vitest-environment happy-dom
// Close the day on screen (OpenSpec changes close-the-day, close-the-day-v2 and
// close-the-day-redesign): the entry points, the three steps (Done, What moves,
// Tomorrow's first thing), nothing written before the close, the close as one batch
// with one Undo, Reopen, the Today row and yesterday's note.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { createProject, createTask, resetDeviceId, REVIEW_DEFAULTS, setTaskCompleted, updateTask } from '../../lib/ops'
import { closeTheDay } from '../../lib/closeDay'
import { canReopenDay, carryOverOf, closeDay, reopenDay } from '../../lib/review'
import { SHORTCUTS } from '../../lib/shortcuts'
import { undoBatch } from '../../lib/undo'
import { setOthersTasksShown } from '../../lib/userPrefs'
import { storeWorkspaces, switchTo } from '../../lib/workspaces'
import type { Task, User } from '../../lib/types'
import { click, flush, key, render, type, waitFor } from '../../ui/test-utils'
import { hideBulkToast } from '../bulk/toastStore'
import { resetPanel } from '../panel'
import { navigate } from '../router'
import { Shell } from '../Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', createdAt: 0 } as User
const NOW = new Date(2026, 9, 14, 18, 42)
const TODAY = '2026-10-14'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  hideBulkToast()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

const shell = async (route: Parameters<typeof navigate>[0]) => { navigate(route); return render(<Shell user={user} onLogout={() => {}} />) }
const stepOf = () => document.querySelector('[data-close-step]')?.getAttribute('data-close-step')
const titleEl = () => document.getElementById('close-step-title')
const figure = (k: string) => document.querySelector(`[data-close-figure="${k}"]`)?.textContent
const doneRows = () => [...document.querySelectorAll('[data-close-done-row]')].map((x) => x.textContent)
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-carry-row]')]
const row = (title: string) => rows().find((l) => l.querySelector('[data-carry-title]')?.textContent === title)!
const rowDecision = (title: string) => row(title)?.getAttribute('data-carry-decision')
const current = () => rows().find((l) => l.getAttribute('aria-current') === 'true')?.querySelector('[data-carry-title]')?.textContent
const doneState = () => document.querySelector<HTMLElement>('[data-day-done]')
const toast = () => document.querySelector('[data-bulk-toast]')?.textContent ?? ''
const task = async (id: string) => (await db.tasks.get(id)) as Task
const toMoves = async () => {
  await waitFor(() => stepOf() === 'done')
  await key(document.body, ']')
  await waitFor(() => stepOf() === 'moves')
}

describe('Close the day is reachable', () => {
  it('From the end of Today: the row follows the last task and opens the first step with focus on its title', async () => {
    for (let i = 1; i <= 5; i++) await createTask({ title: `Task ${i}`, due: { date: TODAY } })
    const r = await shell({ view: 'today' })
    await waitFor(() => document.querySelectorAll('[data-task-id]').length === 5 && !!document.querySelector('[data-close-day]'))
    const row = document.querySelector('[data-close-day]')!
    const tasks = [...document.querySelectorAll('[data-task-id]')]
    expect(tasks[tasks.length - 1].compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(row.getAttribute('data-close-day')).toBe('open')
    await click(row.querySelector('button')!)
    await waitFor(() => location.pathname === '/review/close' && stepOf() === 'done')
    await waitFor(() => document.activeElement === titleEl())
    expect(titleEl()!.textContent).toBe('What got done')
    await r.unmount()
  })

  it('Keyboard path: g then Shift+D opens the screen; the cheat sheet lists it under Go to a view', async () => {
    const r = await shell({ view: 'inbox' })
    await waitFor(() => !!document.querySelector('main h1'), 'the Inbox')
    await key(document.body, 'g')
    await key(document.body, 'D', { shiftKey: true })
    await waitFor(() => location.pathname === '/review/close')
    expect(SHORTCUTS.find((s) => s.id === 'go.close')).toMatchObject({ keys: ['g Shift+D'], section: 'go', scope: 'global' })
    await r.unmount()
  })

  it('Already closed today: the row reads "Day closed, 18:42" and still opens the screen', async () => {
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', closed_at: NOW.getTime(), _clock: {} })
    const r = await shell({ view: 'today' })
    await waitFor(() => document.querySelector('[data-close-day]')?.getAttribute('data-close-day') === 'closed')
    const row = document.querySelector('[data-close-day]')!
    expect(row.textContent).toMatch(/Day closed, (18:42|6:42\sPM)/)
    expect(row.querySelector('[data-reopen-day]')).not.toBeNull()
    await click([...row.querySelectorAll('button')].find((b) => b.textContent?.includes('Close again'))!)
    await waitFor(() => location.pathname === '/review/close')
    await r.unmount()
  })
  it('Reviews off in the workspace: Today has no Close the day row and no yesterday\'s line', async () => {
    await storeWorkspaces([{ id: 'w-p', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1', members: [], groups: [], features: { reviews: false } }])
    await switchTo('w-p')
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', closed_at: NOW.getTime() - 86_400_000, tomorrow_note: 'Start with the slides', _clock: {} })
    await createTask({ title: 'Task 1', due: { date: TODAY } })
    const r = await shell({ view: 'today' })
    await waitFor(() => document.querySelectorAll('[data-task-id]').length === 1)
    await flush()
    expect(document.querySelector('[data-close-day]')).toBeNull()
    expect(document.querySelector('[data-yesterday-line]')).toBeNull()
    await r.unmount()
  })
})

describe('Close the day steps', () => {
  it('A day with a focus: the five completed tasks in completion order, the lead "5 of 8 done · focus 2 of 3"', async () => {
    const ids: string[] = []
    for (let i = 1; i <= 8; i++) ids.push(await createTask({ title: `T${i}`, due: { date: TODAY } }))
    for (const [i, id] of ids.slice(0, 5).entries()) await db.tasks.update(id, { completed_at: NOW.getTime() - (5 - i) * 60_000 })
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', focus_date: TODAY, focus: [ids[0], ids[1], ids[6]].join(','), _clock: {} })
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => figure('planned') === '8' && figure('done') === '5')
    expect(figure('focus')).toBe('2 of 3')
    expect(document.querySelector('[data-close-summary]')!.textContent).toBe('5 of 8 done · focus 2 of 3')
    expect(doneRows()).toEqual(['T1', 'T2', 'T3', 'T4', 'T5'])
    // The weekly review's look (close-the-day-wizard D2): one step card, Back / Next in its footer.
    expect(document.querySelector('[data-close-step] [data-review-nav]')).not.toBeNull()
    expect(document.querySelector('[data-close-step] [data-review-position]')!.textContent).toBe('Step 1 of 3')
    await r.unmount()
  })

  it('More than eight: the first eight and "and n more", which shows the rest in place', async () => {
    for (let i = 1; i <= 11; i++) {
      const id = await createTask({ title: `D${i}`, due: { date: TODAY } })
      await db.tasks.update(id, { completed_at: NOW.getTime() - (12 - i) * 60_000 })
    }
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => doneRows().length === 8)
    expect(document.querySelector('[data-close-done-more]')!.textContent).toBe('and 3 more')
    await click(document.querySelector('[data-close-done-more]')!)
    await waitFor(() => doneRows().length === 11 && !document.querySelector('[data-close-done-more]'))
    await r.unmount()
  })

  it('Agrees with Statistics: the done figure is the per-day count, a deleted task counts nowhere', async () => {
    const kept = await createTask({ title: 'Counted', due: { date: TODAY } })
    const gone = await createTask({ title: 'Deleted', due: { date: TODAY } })
    await setTaskCompleted(kept, true)
    await setTaskCompleted(gone, true)
    await db.tasks.update(gone, { deleted_at: NOW.getTime() })
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => figure('done') === '1')
    expect(doneRows()).toEqual(['Counted'])
    await r.unmount()
  })

  it('Nothing was planned: one line, and Next still leads to What moves', async () => {
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => !!document.querySelector('[data-close-empty]'))
    await click(document.querySelector('[data-review-next]')!)
    await waitFor(() => stepOf() === 'moves')
    expect(document.querySelector('[data-close-nothing]')).not.toBeNull()
    await r.unmount()
  })

  it('Walk the three steps: ] twice and Enter both continue, the third dot is current, the primary action is Close the day, focus follows the title', async () => {
    await createTask({ title: 'Open', due: { date: TODAY } })
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => stepOf() === 'done' && document.activeElement === titleEl())
    expect(titleEl()!.textContent).toBe('What got done')
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'moves' && document.activeElement === titleEl())
    expect(titleEl()!.textContent).toBe('What moves')
    await key(document.body, 'Enter')
    await waitFor(() => stepOf() === 'first' && document.activeElement === titleEl())
    expect(titleEl()!.textContent).toBe('Tomorrow’s first thing')
    expect(document.querySelector('[data-progress-step="first"]')!.getAttribute('aria-current')).toBe('step')
    expect(document.querySelectorAll('[data-progress-step]')).toHaveLength(3)
    expect(document.querySelector('[data-review-finish]')!.textContent).toBe('Close the day')
    expect(document.querySelector('[data-close-now]')).toBeNull()
    await key(document.body, '[')
    await waitFor(() => stepOf() === 'moves')
    expect(document.querySelector('[data-close-now]')!.textContent).toBe('Close the day')
    await r.unmount()
  })

  it('Past Carry over: the What moves dot reads decided, nothing has moved, and no count is shown', async () => {
    const id = await createTask({ title: 'Later', due: { date: TODAY } })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'first')
    const dot = document.querySelector('[data-progress-step="moves"]')!
    expect(dot.textContent).toBe('What moves, decided, not moved yet')
    expect(document.querySelector('[data-review-progress]')!.textContent).not.toMatch(/\d+ left/)
    expect((await task(id)).due).toEqual({ date: TODAY })
    expect(await db.assistantUndo.count()).toBe(0)
    await r.unmount()
  })

  it('Skip to the close: "Close the day" on the first step moves four tasks to tomorrow and shows Done for today', async () => {
    const ids = await Promise.all(['A', 'B', 'C', 'D'].map((title) => createTask({ title, due: { date: TODAY } })))
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => stepOf() === 'done' && figure('planned') === '4')
    await click(document.querySelector('[data-close-now]')!)
    await waitFor(() => !!doneState())
    for (const id of ids) expect((await task(id)).due).toEqual({ date: '2026-10-15' })
    expect((await db.review.get('me'))?.closed_day).toBe(TODAY)
    expect(toast()).toContain('Day closed · 4 moved to tomorrow')
    await r.unmount()
  })

  it('Leave without closing: three decisions, then Esc, write nothing and the tasks stay in Today', async () => {
    const ids = await Promise.all(['One', 'Two', 'Three'].map((title) => createTask({ title, due: { date: TODAY } })))
    const queued = await db.outbox.count()
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await key(document.body, 'y')
    await key(document.body, 'h')
    await key(document.body, 'd')
    await waitFor(() => rowDecision('Three') === 'done')
    await key(document.body, 'Escape')
    await waitFor(() => location.pathname === '/today')
    expect(await db.outbox.count()).toBe(queued)
    for (const id of ids) expect(await task(id)).toMatchObject({ due: { date: TODAY }, completed_at: null })
    await r.unmount()
  })
})

describe('Close the day is the viewer’s (issue 2127)', () => {
  it('From Today, a task assigned to someone else is never planned or listed, not even before the viewer is read', async () => {
    const family = await createProject({ name: 'Family' })
    await db.memberships.put({ projectId: family, role: 'owner', ownerId: 'u1', members: [] })
    await createTask({ title: 'Mine', project_id: family, due: { date: TODAY }, assignee_id: 'u1' })
    await createTask({ title: 'Theirs', project_id: family, due: { date: TODAY }, assignee_id: 'u2' })
    await createTask({ title: 'Free', project_id: family, due: { date: TODAY } })
    const r = await shell({ view: 'today' })
    await waitFor(() => document.querySelectorAll('[data-task-id]').length === 2 && !!document.querySelector('[data-close-day]'))
    // Every planned figure the screen ever shows, from its first frame.
    const planned = new Set<string>()
    const seen = new MutationObserver(() => { const n = figure('planned'); if (n) planned.add(n) })
    seen.observe(document.body, { subtree: true, childList: true, characterData: true })
    await click(document.querySelector('[data-close-day] button')!)
    await waitFor(() => figure('planned') === '2')
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'moves' && rows().length === 2)
    seen.disconnect()
    expect([...planned]).toEqual(['2'])
    expect(rows().map((x) => x.querySelector('[data-carry-title]')!.textContent)).toEqual(['Mine', 'Free'])
    await r.unmount()
  })

  it('Habit series are never carry-over rows: overdue habits stay out (habit-review-exclusion)', async () => {
    const plain = await createTask({ title: 'Plain overdue', due: { date: '2026-10-12' } })
    const build = await createTask({ title: 'Build habit', due: { date: '2026-10-12' }, recurrence: 'every day' })
    await updateTask(build, { habit: true })
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => figure('planned') === '1')
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'moves' && rows().length === 1)
    expect(rows().map((x) => x.querySelector('[data-carry-title]')!.textContent)).toEqual(['Plain overdue'])
    expect(plain).toBeTruthy()
    await r.unmount()
  })

  it('With Show tasks assigned to others on, Today lists Sam’s task and Close the day still leaves it out', async () => {
    const family = await createProject({ name: 'Family' })
    await db.memberships.put({ projectId: family, role: 'owner', ownerId: 'u1', members: [
      { userId: 'u1', name: 'Ada', email: 'a@example.com', role: 'owner' },
      { userId: 'u2', name: 'Sam', email: 's@example.com', role: 'editor' },
    ] })
    await setOthersTasksShown(true)
    await createTask({ title: 'Mine', project_id: family, due: { date: TODAY }, assignee_id: 'u1' })
    const theirs = await createTask({ title: 'Theirs', project_id: family, due: { date: TODAY }, assignee_id: 'u2' })
    await createTask({ title: 'Free', project_id: family, due: { date: TODAY } })
    const r = await shell({ view: 'today' })
    await waitFor(() => !!document.querySelector(`[data-task-id="${theirs}"]`) && !!document.querySelector('[data-close-day]'))
    await click(document.querySelector('[data-close-day] button')!)
    await waitFor(() => figure('planned') === '2')
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'moves' && rows().length === 2)
    expect(rows().map((x) => x.querySelector('[data-carry-title]')!.textContent)).toEqual(['Mine', 'Free'])
    await r.unmount()
  })

  it('A task of Sam’s the viewer ticked today and unticks on the Done step stays off What moves, as Today leaves it out', async () => {
    const family = await createProject({ name: 'Family' })
    await db.memberships.put({ projectId: family, role: 'owner', ownerId: 'u1', members: [
      { userId: 'u1', name: 'Ada', email: 'a@example.com', role: 'owner' },
      { userId: 'u2', name: 'Sam', email: 's@example.com', role: 'editor' },
    ] })
    await createTask({ title: 'Mine', project_id: family, due: { date: TODAY }, assignee_id: 'u1' })
    const theirs = await createTask({ title: 'Theirs', project_id: family, due: { date: TODAY }, assignee_id: 'u2' })
    await setTaskCompleted(theirs, true)
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => doneRows().length === 1)
    const toggle = document.querySelector<HTMLElement>(`[data-close-done-row="${theirs}"] [data-close-done-toggle]`)!
    await click(toggle)
    await waitFor(async () => !(await task(theirs)).completed_at && toggle.getAttribute('aria-checked') === 'false')
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'moves' && rows().length === 1)
    expect(rows().map((x) => x.querySelector('[data-carry-title]')!.textContent)).toEqual(['Mine'])
    await click(document.querySelector('[data-close-now]')!)
    await waitFor(() => !!doneState())
    expect((await task(theirs)).due).toEqual({ date: TODAY })
    await r.unmount()
  })
})

describe('What moves', () => {
  it('Default carry-over: every row on Tomorrow; closing writes ONE batch, "Day closed · 3 moved to tomorrow", Undo puts all back', async () => {
    const timed = await createTask({ title: 'Timed', due: { date: TODAY, time: '14:00' } })
    const overdue = await createTask({ title: 'Overdue', due: { date: '2026-10-12' } })
    const started = await createTask({ title: 'Started' })
    await db.tasks.update(started, { start: '2026-10-13' })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await waitFor(() => rows().length === 3)
    expect(rows().map((l) => l.getAttribute('data-carry-decision'))).toEqual(['tomorrow', 'tomorrow', 'tomorrow'])
    expect(row('Timed').querySelector('[data-carry-reason]')!.textContent).toMatch(/Due today at (14:00|2:00\sPM)/)
    expect(row('Overdue').querySelector('[data-carry-reason]')!.textContent).toContain('Open since')
    expect(row('Started').querySelector('[data-carry-reason]')!.textContent).toBe('Started')
    expect(row('Timed').querySelector('[data-segment="tomorrow"]')!.getAttribute('aria-checked')).toBe('true')
    await click(document.querySelector('[data-close-now]')!)
    await waitFor(() => toast().includes('Day closed · 3 moved to tomorrow'))
    expect((await task(timed)).due).toEqual({ date: '2026-10-15', time: '14:00' })
    expect((await task(overdue)).due).toEqual({ date: '2026-10-15' })
    expect([(await task(started)).due, (await task(started)).start]).toEqual([{ date: '2026-10-15' }, null])
    expect(await db.assistantUndo.count()).toBe(1)
    await click([...document.querySelectorAll('[data-bulk-toast] button')].find((b) => b.textContent === 'Undo')!)
    await waitFor(() => toast().startsWith('Undone: Day closed'))
    expect((await task(timed)).due).toEqual({ date: TODAY, time: '14:00' })
    expect((await task(started)).start).toBe('2026-10-13')
    expect((await db.review.get('me'))?.closed_at).toBe(0)
    await r.unmount()
  })

  it('Mixed decisions: y on the first row, h on the second, Friday through p on the third; y parks instead of tracking time; one Undo', async () => {
    const a = await createTask({ title: 'Alpha', due: { date: TODAY }, priority: 1 })
    const b = await createTask({ title: 'Bravo', due: { date: TODAY }, priority: 2 })
    const c = await createTask({ title: 'Charlie', due: { date: TODAY }, priority: 3 })
    const outboxAtStart = await db.outbox.count()
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await waitFor(() => current() === 'Alpha')
    await key(document.body, 'y')
    await waitFor(() => current() === 'Bravo' && rowDecision('Alpha') === 'someday')
    expect(await db.timeEntries.count()).toBe(0)
    await key(document.body, 'h')
    await waitFor(() => current() === 'Charlie' && rowDecision('Bravo') === 'keep')
    await key(document.body, 'p')
    await waitFor(() => !!document.querySelector('[role="dialog"] input'))
    const input = document.querySelector<HTMLInputElement>('[role="dialog"] input')!
    await type(input, '2026-10-16')
    await key(input, 'Enter')
    await waitFor(() => rowDecision('Charlie') === 'day' && !!row('Charlie').querySelector('[data-carry-day]'))
    expect(await db.outbox.count()).toBe(outboxAtStart)
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'first')
    await click(document.querySelector('[data-review-finish]')!)
    await waitFor(() => toast().includes('Day closed · 2 tasks carried over'))
    expect([(await task(a)).start, (await task(a)).due]).toEqual(['someday', null])
    expect((await task(b)).due).toEqual({ date: TODAY })
    expect((await task(c)).due).toEqual({ date: '2026-10-16' })
    await key(document.body, 'z', { ctrlKey: true })
    await waitFor(() => toast().startsWith('Undone: Day closed'))
    expect([(await task(a)).start, (await task(a)).due, (await task(c)).due]).toEqual([null, { date: TODAY }, { date: TODAY }])
    await r.unmount()
  })

  it('Read-only task: its row keeps its place with no choice, and closing writes nothing for it', async () => {
    const shared = await createProject({ name: 'Family' })
    await db.memberships.put({ projectId: shared, role: 'viewer', ownerId: 'someone', members: [] })
    const viewer = await createTask({ title: 'Their task', project_id: shared, due: { date: TODAY } })
    const mine = await createTask({ title: 'Mine', due: { date: TODAY } })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await waitFor(() => rows().length === 2)
    expect(row('Their task').querySelector('[data-carry-choices]')).toBeNull()
    expect(row('Their task').querySelector('[data-carry-readonly]')!.textContent).toBe('Keeps its place')
    expect(rowDecision('Their task')).toBe('keep')
    await click(document.querySelector('[data-close-now]')!)
    await waitFor(() => toast().includes('Day closed · 1 moved to tomorrow'))
    expect((await task(viewer)).due).toEqual({ date: TODAY })
    expect((await task(mine)).due).toEqual({ date: '2026-10-15' })
    await r.unmount()
  })

  it('Done already: d completes a task and rolls a weekly series in the same batch; the row menu offers it too', async () => {
    const finished = await createTask({ title: 'Finished', due: { date: TODAY } })
    const weekly = await createTask({ title: 'Weekly', due: { date: TODAY }, recurrence: 'every wednesday' })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await waitFor(() => rows().length === 2)
    await key(document.body, 'd')
    await waitFor(() => rowDecision('Finished') === 'done')
    // The second through its row menu.
    await click(row('Weekly').querySelector('[data-carry-menu]')!)
    await waitFor(() => !!document.querySelector('[data-carry-choice="done"]'))
    await click(document.querySelector('[data-carry-choice="done"]')!)
    await waitFor(() => rowDecision('Weekly') === 'done')
    expect((await task(finished)).completed_at).toBeNull()
    await click(document.querySelector('[data-close-now]')!)
    await waitFor(() => toast().includes('Day closed · 2 tasks carried over'))
    expect((await task(finished)).completed_at).not.toBeNull()
    expect(await task(weekly)).toMatchObject({ completed_at: null, due: { date: '2026-10-21' } })
    await r.unmount()
  })

  it('Change an earlier decision: k goes back to the first row and t sets Tomorrow again', async () => {
    const first = await createTask({ title: 'First', due: { date: TODAY }, priority: 1 })
    await createTask({ title: 'Second', due: { date: TODAY }, priority: 2 })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await waitFor(() => current() === 'First')
    await key(document.body, 'y')
    await waitFor(() => current() === 'Second' && rowDecision('First') === 'someday')
    await key(document.body, 'k')
    await waitFor(() => current() === 'First')
    await key(document.body, 't')
    await waitFor(() => rowDecision('First') === 'tomorrow')
    expect(row('First').querySelector('[data-segment="tomorrow"]')!.getAttribute('aria-checked')).toBe('true')
    await key(document.body, 'j')
    await waitFor(() => current() === 'Second')
    await click(document.querySelector('[data-close-now]')!)
    await waitFor(() => !!doneState())
    expect((await task(first)).due).toEqual({ date: '2026-10-15' })
    await r.unmount()
  })

  it('All to tomorrow: Shift+T and the lead button reset Someday and Later to Tomorrow', async () => {
    for (const title of ['R1', 'R2', 'R3', 'R4', 'R5']) await createTask({ title, due: { date: TODAY } })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await waitFor(() => rows().length === 5)
    await click(row('R2').querySelector('[data-segment="someday"]')!)
    await click(row('R4').querySelector('[data-segment="day"]')!)
    await waitFor(() => !!document.querySelector('[role="dialog"] input'))
    const input = document.querySelector<HTMLInputElement>('[role="dialog"] input')!
    await type(input, '2026-10-20')
    await key(input, 'Enter')
    await waitFor(() => rowDecision('R4') === 'day' && rowDecision('R2') === 'someday')
    await key(document.body, 'T', { shiftKey: true })
    await waitFor(() => rows().every((l) => l.getAttribute('data-carry-decision') === 'tomorrow'))
    await click(row('R1').querySelector('[data-segment="someday"]')!)
    await waitFor(() => rowDecision('R1') === 'someday')
    await click(document.querySelector('[data-close-all-tomorrow]')!)
    await waitFor(() => rows().every((l) => l.getAttribute('data-carry-decision') === 'tomorrow'))
    await r.unmount()
  })

  it('No accidental completion: clicking a row or the list writes nothing until the day is closed', async () => {
    const id = await createTask({ title: 'Careful', due: { date: TODAY } })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await waitFor(() => rows().length === 1)
    const queued = await db.outbox.count()
    await click(row('Careful').querySelector('[data-carry-title]')!)
    await click(row('Careful'))
    await click(row('Careful').querySelector('[data-segment="someday"]')!)
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- asserts the absence of a write
    await flush(60)
    expect(row('Careful').querySelector('[role="checkbox"], [data-check]')).toBeNull()
    expect([await db.outbox.count(), (await task(id)).completed_at, (await task(id)).due]).toEqual([queued, null, { date: TODAY }])
    await r.unmount()
  })
})

describe('Tomorrow’s first thing', () => {
  it('Pick the first thing: tomorrow lists tonight’s moves; the pick becomes tomorrow’s focus, which the Daily check shows the next morning', async () => {
    await createTask({ title: 'Call the plumber', due: { date: TODAY } })
    const invoice = await createTask({ title: 'Send the invoice to Ana', due: { date: '2026-10-15' } })
    await createTask({ title: 'Parked', due: { date: TODAY } })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await waitFor(() => rows().length === 2)
    await click(row('Parked').querySelector('[data-segment="someday"]')!)
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'first')
    const options = () => [...document.querySelectorAll<HTMLElement>('[data-close-first]')].map((x) => x.textContent)
    expect(options()).toEqual(expect.arrayContaining(['Call the plumber', 'Send the invoice to Ana']))
    expect(options()).not.toContain('Parked')
    expect([...document.querySelectorAll('[data-close-first]')].every((x) => x.getAttribute('aria-checked') === 'false')).toBe(true)
    await click(document.querySelector(`[data-close-first="${invoice}"]`)!)
    await waitFor(() => document.querySelector(`[data-close-first="${invoice}"]`)!.getAttribute('aria-checked') === 'true')
    await click(document.querySelector('[data-review-finish]')!)
    await waitFor(() => !!doneState())
    expect(document.querySelector('[data-day-done-first]')!.textContent).toBe('Tomorrow starts with Send the invoice to Ana')
    expect(await db.review.get('me')).toMatchObject({ focus_date: '2026-10-15', focus: invoice })
    await r.unmount()
    vi.setSystemTime(new Date(2026, 9, 15, 8, 0))
    const r2 = await shell({ view: 'today' })
    await waitFor(() => (document.querySelector('[data-group="focus"]')?.textContent ?? '').includes('Send the invoice to Ana'))
    await r2.unmount()
  })

  it('Nothing chosen: closing writes no focus field; the note preview says where the line appears', async () => {
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', focus_date: TODAY, focus: 'x', _clock: {} })
    await createTask({ title: 'Tomorrow thing', due: { date: '2026-10-15' } })
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => stepOf() === 'done')
    await key(document.body, ']')
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'first')
    expect(document.querySelector('[data-close-note-preview]')).toBeNull()
    await type(document.querySelector<HTMLInputElement>('[data-close-note-input]')!, 'Call Ana first')
    await waitFor(() => document.querySelector('[data-close-note-preview]')?.textContent === 'Tomorrow Today starts with: “Call Ana first”')
    const queued = await db.outbox.count()
    await click(document.querySelector('[data-review-finish]')!)
    await waitFor(() => !!doneState())
    expect((await db.outbox.toArray()).slice(queued).some((o) => o.field.startsWith('focus'))).toBe(false)
    expect(await db.review.get('me')).toMatchObject({ focus_date: TODAY, focus: 'x', tomorrow_note: 'Call Ana first' })
    expect(document.querySelector('[data-day-done-first]')).toBeNull()
    await r.unmount()
  })

  it('Undo restores the focus: today’s two focus tasks come back and nothing is seeded for tomorrow', async () => {
    const f1 = await createTask({ title: 'Focus 1', due: { date: TODAY } })
    const f2 = await createTask({ title: 'Focus 2', due: { date: TODAY } })
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', focus_date: TODAY, focus: `${f1},${f2}`, _clock: {} })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'first' && !!document.querySelector(`[data-close-first="${f1}"]`))
    await click(document.querySelector(`[data-close-first="${f1}"]`)!)
    await key(document.body, 'Enter')
    await waitFor(() => !!doneState())
    expect(await db.review.get('me')).toMatchObject({ focus_date: '2026-10-15', focus: f1 })
    await click([...document.querySelectorAll('[data-bulk-toast] button')].find((b) => b.textContent === 'Undo')!)
    await waitFor(() => toast().startsWith('Undone: Day closed'))
    expect(await db.review.get('me')).toMatchObject({ focus_date: TODAY, focus: `${f1},${f2}`, closed_at: 0 })
    expect([(await task(f1)).due, (await task(f2)).due]).toEqual([{ date: TODAY }, { date: TODAY }])
    await r.unmount()
  })
})

describe('Closing the day', () => {
  const closeFromFirst = async (note: string) => {
    await waitFor(() => stepOf() === 'done')
    await key(document.body, ']')
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'first')
    const input = document.querySelector<HTMLInputElement>('[data-close-note-input]')!
    if (note) await type(input, note)
    await act(async () => { input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => !!doneState())
    return input
  }

  it('Close with a note: the review row holds the time and the trimmed note; Done for today; Back to Today ends with "Day closed"', async () => {
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => stepOf() === 'done')
    expect(document.querySelector<HTMLInputElement>('[data-close-note-input]')).toBeNull()
    await closeFromFirst('  Start with the invoice ')
    const row = await db.review.get('me')
    expect([row?.closed_at, row?.closed_day, row?.tomorrow_note]).toEqual([NOW.getTime(), TODAY, 'Start with the invoice'])
    expect(document.querySelector('[data-day-done-note]')!.textContent).toBe('“Start with the invoice”')
    expect(document.activeElement).toBe(document.querySelector('[data-day-done-back]'))
    await click(document.querySelector('[data-day-done-back]')!)
    await waitFor(() => location.pathname === '/today')
    await waitFor(() => /Day closed, (18:42|6:42\sPM)/.test(document.querySelector('[data-close-day]')?.textContent ?? ''))
    await r.unmount()
  })

  it('Close with carry-over: 5 done, 3 moved to tomorrow, 1 kept, the first thing named, the drawing and no score; showing it wrote nothing', async () => {
    for (let i = 0; i < 5; i++) {
      const id = await createTask({ title: `Done ${i}`, due: { date: TODAY } })
      await db.tasks.update(id, { completed_at: NOW.getTime() - 3_600_000 })
    }
    for (const title of ['Move a', 'Move b', 'Move c', 'Stay']) await createTask({ title, due: { date: TODAY } })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await waitFor(() => rows().length === 4)
    await click(row('Stay').querySelector('[data-carry-menu]')!)
    await waitFor(() => !!document.querySelector('[data-carry-choice="keep"]'))
    await click(document.querySelector('[data-carry-choice="keep"]')!)
    await waitFor(() => rowDecision('Stay') === 'keep')
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'first' && document.querySelectorAll('[data-close-first]').length === 3)
    await click([...document.querySelectorAll('[data-close-first]')].find((x) => x.textContent === 'Move b')!)
    const input = document.querySelector<HTMLInputElement>('[data-close-note-input]')!
    await act(async () => { input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => !!doneState())
    const outbox = await db.outbox.count()
    expect(doneState()!.querySelector('[data-illustration="day-done"]')!.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(doneState()!.querySelector('h2')!.textContent).toMatch(/^Day closed, (18:42|6:42\sPM)$/)
    expect(document.querySelector('[data-day-done-figures]')!.textContent).toBe('5 done, 3 moved to tomorrow, 1 kept')
    expect(document.querySelector('[data-day-done-first]')!.textContent).toBe('Tomorrow starts with Move b')
    expect(document.querySelector('[data-day-done-note]')).toBeNull()
    expect(document.querySelector('[data-close-step]')).toBeNull()
    expect(doneState()!.textContent).not.toMatch(/streak|score/i)
    // Undo for the close just made (close-the-day-wizard D6), in place of Reopen.
    expect(doneState()!.querySelector('[data-day-done-undo]')).not.toBeNull()
    expect(doneState()!.querySelector('[data-reopen-day]')).toBeNull()
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- asserts the absence of a write
    await flush(60)
    expect(await db.outbox.count()).toBe(outbox)
    // Escape goes back to Today as well.
    await key(document.activeElement!, 'Escape')
    await waitFor(() => location.pathname === '/today')
    await r.unmount()
  })

  it('Nothing was planned: "Nothing was planned today", no figures beyond it, no quoted line', async () => {
    const r = await shell({ view: 'review', step: 'close' })
    await closeFromFirst('')
    expect(document.querySelector('[data-day-done-figures]')!.textContent).toBe('Nothing was planned today')
    expect(document.querySelector('[data-day-done-note]')).toBeNull()
    await r.unmount()
  })

  it('Reload: the route shows the ordinary first step with "Day closed" in its header', async () => {
    const r = await shell({ view: 'review', step: 'close' })
    await closeFromFirst('')
    await r.unmount()
    const r2 = await shell({ view: 'review', step: 'close' })
    await waitFor(() => stepOf() === 'done')
    expect(document.querySelector('[data-day-done]')).toBeNull()
    expect(document.body.textContent).toMatch(/Day closed, (18:42|6:42\sPM)/)
    await r2.unmount()
  })

  it('Closing across midnight: opened at 23:59, closed at 00:02, the day started on is the day closed', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date(2026, 9, 14, 23, 59))
    const done = await createTask({ title: 'Done tonight', due: { date: TODAY } })
    await db.tasks.update(done, { completed_at: new Date(2026, 9, 14, 20, 0).getTime() })
    const ids = await Promise.all(['Left 1', 'Left 2', 'Left 3'].map((title) => createTask({ title, due: { date: TODAY } })))
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => figure('planned') === '4' && figure('done') === '1')
    // Midnight passes while the screen is open; the app's minute tick runs.
    vi.setSystemTime(new Date(2026, 9, 15, 0, 2))
    await act(async () => { vi.advanceTimersByTime(60_000) })
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- asserts the figures do not change after the tick
    await flush(60)
    expect([figure('planned'), figure('done')]).toEqual(['4', '1'])
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'moves' && rows().length === 3)
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'first')
    await type(document.querySelector<HTMLInputElement>('[data-close-note-input]')!, 'Start with the invoice')
    const input = document.querySelector<HTMLInputElement>('[data-close-note-input]')!
    await act(async () => { input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => !!document.querySelector('[data-day-done]'))
    for (const id of ids) expect((await task(id)).due).toEqual({ date: '2026-10-15' })
    expect(await db.review.get('me')).toMatchObject({ closed_day: TODAY, tomorrow_note: 'Start with the invoice' })
    // The day closed has ended, so no Reopen; Thursday's Today starts with the note.
    expect(document.querySelector('[data-day-done] [data-reopen-day]')).toBeNull()
    // Nor Undo: it lasts as long as Reopen would (close-the-day-wizard D6).
    expect(document.querySelector('[data-day-done-undo]')).toBeNull()
    await r.unmount()
    const r2 = await shell({ view: 'today' })
    await waitFor(() => (document.querySelector('[data-yesterday-line]')?.textContent ?? '').includes('Start with the invoice'))
    await r2.unmount()
  })

  it('Reduced motion: the state only fades in (an opacity transition), with no movement', async () => {
    const r = await shell({ view: 'review', step: 'close' })
    await closeFromFirst('')
    const cls = doneState()!.className
    expect(cls).toContain('transition-opacity')
    expect(cls).not.toMatch(/translate|scale|animate-/)
    await waitFor(() => doneState()!.className.includes('opacity-100'))
    await r.unmount()
  })
})

describe('the morning note', () => {
  it("Yesterday's note in the morning: shown in Today's header, gone once today is closed (fewer-destinations D5)", async () => {
    vi.setSystemTime(new Date(2026, 9, 15, 8, 0))
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', closed_at: NOW.getTime(), tomorrow_note: 'Start with the invoice', _clock: {} })
    const r = await shell({ view: 'today' })
    await waitFor(() => !!document.querySelector('[data-yesterday-line]'))
    const note = document.querySelector('[data-yesterday-line]')!
    expect(note.textContent).toContain('Start with the invoice')
    await act(async () => { await closeDay('', '2026-10-15') })
    await waitFor(() => !document.querySelector('[data-yesterday-line]'))
    await r.unmount()
  })

  it('No note: closed yesterday without a note, or never, shows no note line', async () => {
    vi.setSystemTime(new Date(2026, 9, 15, 8, 0))
    const r = await shell({ view: 'today' })
    await waitFor(() => !!document.querySelector('[data-list-page]'))
    expect(document.querySelector('[data-yesterday-line]')).toBeNull()
    await act(async () => { await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', closed_at: NOW.getTime(), tomorrow_note: '', _clock: {} }) })
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- asserts the note stays away after the write
    await flush(100)
    expect(document.querySelector('[data-yesterday-line]')).toBeNull()
    await r.unmount()
  })
})

describe('Reopen the day (ux-feedback-2)', () => {
  const carry = async (ids: string[], note = '') => {
    const tasks = await Promise.all(ids.map(task))
    return closeTheDay({ decisions: new Map(), tasks: tasks.map((x) => ({ task: x, editable: true })), day: TODAY, note, first: null })
  }

  it('Closing records what it changed on the review row, and its Undo empties the record again', async () => {
    const timed = await createTask({ title: 'Timed', due: { date: TODAY, time: '14:00' } })
    const started = await createTask({ title: 'Started' })
    await db.tasks.update(started, { start: '2026-10-13' })
    const r = await carry([timed, started])
    const record = carryOverOf(await db.review.get('me'))!
    expect(record.date).toBe(TODAY)
    expect(record.items).toEqual(expect.arrayContaining([
      { id: timed, field: 'due', before: { date: TODAY, time: '14:00' }, after: { date: '2026-10-15', time: '14:00' } },
      { id: started, field: 'start', before: '2026-10-13', after: null },
    ]))
    const u = await undoBatch(r.entry!.id)
    expect(u.restored).toBe(2)
    expect((await db.review.get('me'))?.carry_over).toBe('')
  })

  it('Reopen after the toast is gone: tasks back in Today, the row offers Close the day, the note is kept', async () => {
    const ids = await Promise.all(['One', 'Two', 'Three', 'Four'].map((title) => createTask({ title, due: { date: TODAY } })))
    await carry(ids, 'Start with the invoice')
    hideBulkToast()
    const r = await shell({ view: 'today' })
    await waitFor(() => !!document.querySelector('[data-reopen-day]'))
    await click(document.querySelector('[data-reopen-day]')!)
    await waitFor(() => toast().includes('Day reopened, 4 tasks back in Today'))
    expect(toast()).toContain('Undo')
    for (const id of ids) expect((await task(id)).due).toEqual({ date: TODAY })
    const row = await db.review.get('me')
    expect([row?.closed_at, row?.carry_over, row?.tomorrow_note]).toEqual([0, '', 'Start with the invoice'])
    await waitFor(() => document.querySelector('[data-close-day]')?.getAttribute('data-close-day') === 'open')
    expect(document.querySelector('[data-reopen-day]')).toBeNull()
    await r.unmount()
  })

  it('A task changed since the close stays where it is and is named', async () => {
    const ids = await Promise.all(['A1', 'A2', 'A3', 'A4', 'Moved by hand'].map((title) => createTask({ title, due: { date: TODAY } })))
    await carry(ids)
    await db.tasks.update(ids[4], { due: { date: '2026-10-16' } })
    const result = await reopenDay(TODAY)
    expect([result.restored, result.skipped]).toEqual([4, ['Moved by hand']])
    expect((await task(ids[4])).due).toEqual({ date: '2026-10-16' })
    expect((await task(ids[0])).due).toEqual({ date: TODAY })
  })

  it('Next morning: no Reopen for yesterday, and the row offers Close the day', async () => {
    await closeDay('', '2026-10-13', new Date(2026, 9, 13, 21, 0).getTime())
    expect(canReopenDay(await db.review.get('me'), TODAY)).toBe(false)
    expect((await reopenDay(TODAY)).entry).toBeNull()
    const r = await shell({ view: 'today' })
    await waitFor(() => document.querySelector('[data-close-day]')?.getAttribute('data-close-day') === 'open')
    expect(document.querySelector('[data-reopen-day]')).toBeNull()
    await r.unmount()
  })

  it('The Close the day screen offers Reopen while the day is closed', async () => {
    await db.review.put({ ...REVIEW_DEFAULTS, id: 'me', closed_at: NOW.getTime() - 60_000, _clock: {} })
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => !!document.querySelector('[data-reopen-day]'))
    await click(document.querySelector('[data-reopen-day]')!)
    await waitFor(() => toast().includes('Day reopened'))
    expect((await db.review.get('me'))?.closed_at).toBe(0)
    await r.unmount()
  })
})

// Undo in the wizard (close-the-day-wizard D3, D4, D6).
describe('Undo in Close the day', () => {
  const undoButton = () => document.querySelector<HTMLElement>('[data-close-undo]')

  it('Undo a decision: the button appears with the first choice, puts the row back, and Ctrl+Z does the same', async () => {
    for (const title of ['First', 'Second']) await createTask({ title, due: { date: TODAY } })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await waitFor(() => rows().length === 2)
    expect(undoButton()).toBeNull()
    await key(document.body, 'y')
    await waitFor(() => rowDecision('First') === 'someday' && !!undoButton())
    await key(document.body, 'h')
    await waitFor(() => rowDecision('Second') === 'keep')
    await click(undoButton()!)
    await waitFor(() => rowDecision('Second') === 'tomorrow')
    expect(rowDecision('First')).toBe('someday')
    await key(document.body, 'z', { ctrlKey: true })
    await waitFor(() => rowDecision('First') === 'tomorrow' && !undoButton())
    // Nothing was written by deciding or undoing.
    expect(await db.assistantUndo.count()).toBe(0)
    await r.unmount()
  })

  it('Undo All to tomorrow and the first thing: each comes back as it was', async () => {
    await createTask({ title: 'Park me', due: { date: TODAY } })
    await createTask({ title: 'Due tomorrow', due: { date: '2026-10-15' } })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await key(document.body, 'y')
    await waitFor(() => rowDecision('Park me') === 'someday')
    await key(document.body, 'T', { shiftKey: true })
    await waitFor(() => rowDecision('Park me') === 'tomorrow')
    await click(undoButton()!)
    await waitFor(() => rowDecision('Park me') === 'someday')
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'first' && document.querySelectorAll('[data-close-first]').length === 1)
    await click(document.querySelector('[data-close-first]')!)
    await waitFor(() => document.querySelector('[data-close-first]')!.getAttribute('aria-checked') === 'true')
    await click(undoButton()!)
    await waitFor(() => document.querySelector('[data-close-first]')!.getAttribute('aria-checked') === 'false')
    await r.unmount()
  })

  it('The first step: unticking a done task reopens it, it joins What moves, and Undo completes it again', async () => {
    const id = await createTask({ title: 'Not really done', due: { date: TODAY } })
    await setTaskCompleted(id, true)
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => figure('done') === '1')
    const toggle = () => document.querySelector<HTMLElement>(`[data-close-done-row="${id}"] [data-close-done-toggle]`)!
    expect(toggle().getAttribute('aria-checked')).toBe('true')
    await click(toggle())
    await waitFor(async () => !(await task(id)).completed_at && toggle().getAttribute('aria-checked') === 'false')
    // The row stays, so it can be ticked again; the figures follow; the toast offers Undo too.
    expect(doneRows()).toEqual(['Not really done'])
    await waitFor(() => figure('done') === undefined || figure('done') === '0')
    await waitFor(() => toast().includes('Task reopened'), 'the reopen toast')
    await click(undoButton()!)
    await waitFor(async () => !!(await task(id)).completed_at && !undoButton())
    await click(toggle())
    await waitFor(async () => !(await task(id)).completed_at)
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'moves' && rows().length === 1)
    expect(rowDecision('Not really done')).toBe('tomorrow')
    await r.unmount()
  })

  it('Undo after closing: the evening is put back and the steps return with their decisions', async () => {
    const keep = await createTask({ title: 'Keep', due: { date: TODAY } })
    const move = await createTask({ title: 'Move', due: { date: TODAY } })
    const r = await shell({ view: 'review', step: 'close' })
    await toMoves()
    await key(document.body, 'h')
    await waitFor(() => rowDecision('Keep') === 'keep')
    await click(document.querySelector('[data-close-now]')!)
    await waitFor(() => !!doneState())
    await waitFor(async () => (await task(move)).due?.date === '2026-10-15')
    await click(doneState()!.querySelector('[data-day-done-undo]')!)
    await waitFor(() => stepOf() === 'moves' && rows().length === 2)
    expect(rowDecision('Keep')).toBe('keep')
    expect((await task(move)).due).toEqual({ date: TODAY })
    expect((await task(keep)).due).toEqual({ date: TODAY })
    expect((await db.review.get('me'))?.closed_at).toBe(0)
    await waitFor(() => document.activeElement === titleEl())
    await r.unmount()
  })

  it('Undo the close from Ctrl+Z on Done for today: back to the steps as well', async () => {
    await createTask({ title: 'Move', due: { date: TODAY } })
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => stepOf() === 'done' && figure('planned') === '1')
    await click(document.querySelector('[data-close-now]')!)
    await waitFor(() => !!doneState())
    await waitFor(async () => !!(await db.review.get('me'))?.closed_at)
    await key(document.body, 'z', { ctrlKey: true })
    await waitFor(() => stepOf() === 'done' && !doneState())
    expect((await db.review.get('me'))?.closed_at).toBe(0)
    await r.unmount()
  })

  it('Tasks unticked that Today does not list join What moves as they are, and only an explicit choice dates them', async () => {
    const undated = await createTask({ title: 'Undated' })
    const later = await createTask({ title: 'Later on', due: { date: '2026-10-20' } })
    const parked = await createTask({ title: 'Parked' })
    await db.tasks.update(parked, { start: 'someday' })
    for (const id of [undated, later, parked]) await setTaskCompleted(id, true)
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => doneRows().length === 3)
    const toggle = (id: string) => document.querySelector<HTMLElement>(`[data-close-done-row="${id}"] [data-close-done-toggle]`)!
    for (const id of [undated, later, parked]) {
      await click(toggle(id))
      await waitFor(async () => !(await task(id)).completed_at)
    }
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'moves' && rows().length === 3)
    // No choice made for them: they stay as they are, and say so.
    for (const title of ['Undated', 'Later on', 'Parked']) {
      expect(rowDecision(title)).toBe('keep')
      expect(row(title).querySelector('[data-carry-reason]')!.textContent).toBe('Reopened')
      expect(row(title).querySelector('[data-carry-choices] [aria-checked="true"]')).toBeNull()
    }
    await click(row('Undated').querySelector('[data-carry-menu]')!)
    await waitFor(() => !!document.querySelector('[data-carry-choice="keep"]'))
    expect(document.querySelector('[data-carry-choice="keep"]')!.textContent).toContain('Leave as it is')
    await key(document.activeElement!, 'Escape')
    // All to tomorrow leaves them alone; an explicit Tomorrow moves one.
    await key(document.body, 'T', { shiftKey: true })
    expect(rowDecision('Later on')).toBe('keep')
    await click(row('Undated').querySelector('[data-segment="tomorrow"]')!)
    await waitFor(() => rowDecision('Undated') === 'tomorrow')
    // Back and forth keeps the rows on both steps.
    await key(document.body, '[')
    await waitFor(() => stepOf() === 'done' && doneRows().length === 3)
    expect(toggle(undated).getAttribute('aria-checked')).toBe('false')
    await key(document.body, ']')
    await waitFor(() => stepOf() === 'moves' && rows().length === 3)
    await click(document.querySelector('[data-close-now]')!)
    await waitFor(() => !!doneState())
    await waitFor(async () => (await task(undated)).due?.date === '2026-10-15')
    expect((await task(later)).due).toEqual({ date: '2026-10-20' })
    expect((await task(parked)).start).toBe('someday')
    expect((await task(parked)).due ?? null).toBeNull()
    await r.unmount()
  })

  it('An untick undone from its toast leaves no dead Undo; a redo brings it back', async () => {
    const id = await createTask({ title: 'A', due: { date: TODAY } })
    await setTaskCompleted(id, true)
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => figure('done') === '1')
    await click(document.querySelector(`[data-close-done-row="${id}"] [data-close-done-toggle]`)!)
    await waitFor(async () => !(await task(id)).completed_at && !!undoButton())
    await waitFor(() => !!document.querySelector('[data-toast-undo]'))
    await click(document.querySelector('[data-toast-undo]')!)
    await waitFor(async () => !!(await task(id)).completed_at && !undoButton())
    await key(document.body, 'Z', { ctrlKey: true, shiftKey: true })
    await waitFor(async () => !(await task(id)).completed_at && !!undoButton())
    await click(undoButton()!)
    await waitFor(async () => !!(await task(id)).completed_at && !undoButton())
    await r.unmount()
  })

  it('Undo on Done for today that restores nothing stays there and offers Reopen', async () => {
    await createTask({ title: 'Move', due: { date: TODAY } })
    const r = await shell({ view: 'review', step: 'close' })
    await waitFor(() => stepOf() === 'done' && figure('planned') === '1')
    await click(document.querySelector('[data-close-now]')!)
    await waitFor(() => !!doneState()?.querySelector('[data-day-done-undo]'))
    // The batch is gone from this device's history (pruned, or signed out and back).
    await db.assistantUndo.clear()
    await click(doneState()!.querySelector('[data-day-done-undo]')!)
    await waitFor(() => !!doneState()?.querySelector('[data-reopen-day]'))
    expect(doneState()!.querySelector('[data-day-done-undo]')).toBeNull()
    expect((await db.review.get('me'))?.closed_at).toBeGreaterThan(0)
    await r.unmount()
  })
})
