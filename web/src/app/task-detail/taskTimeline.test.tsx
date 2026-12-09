// @vitest-environment happy-dom
// The task timeline (OpenSpec change task-panel-timeline; web-app "Task timeline",
// "Timeline filter", "Version history and Time entries from the task", "Task panel
// comment composer"): comments and changes in one list oldest first, the All and
// Comments filter, the remembered tab read once, and the two dialogs from the task.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createComment } from '../../lib/comments'
import { db, useDatabase } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { applyOps, createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import type { ActivityEvent, ActivityPage, ChangeSet, HistoryPage, Task } from '../../lib/types'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import { setRichComposer } from './Composer'
import { OLD_TAB_KEY, readTimelineFilter, TaskTimeline, TIMELINE_KEY } from './TaskTimeline'
import { openTaskTime, showTaskDialog } from './taskDialogs'
import { openTaskPanel } from '../panel'

// The plain composer field (the rich editor has its own tests in richComposer.test.tsx).
setRichComposer(false)

const fetchHistory = vi.fn<(entity: string, id: string, before?: number) => Promise<HistoryPage>>()
vi.mock('../../lib/history', async (orig) => ({ ...(await orig<typeof import('../../lib/history')>()), fetchHistory: (...a: [string, string, number?]) => fetchHistory(...a) }))
const fetchActivity = vi.fn<(entity: string, id: string, before?: string) => Promise<ActivityPage>>()
vi.mock('../../lib/activity', async (orig) => ({ ...(await orig<typeof import('../../lib/activity')>()), fetchActivity: (...a: [string, string, string?]) => fetchActivity(...a) }))
vi.mock('../../lib/sync', async (orig) => ({ ...(await orig<typeof import('../../lib/sync')>()), syncNow: vi.fn(async () => {}) }))
// Features switched off for one test (workspace-feature-switches): the rest read the real switch.
const off = vi.hoisted(() => new Set<string>())
vi.mock('../../lib/features', async (orig) => {
  const m = await orig<typeof import('../../lib/features')>()
  return { ...m, useFeature: (id: Parameters<typeof m.useFeature>[0]) => (off.has(id) ? false : m.useFeature(id)) }
})

const DAY = 86_400_000
const MONDAY = new Date(2026, 9, 12, 9, 0).getTime()
let k = 0
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(MONDAY)
  localStorage.clear()
  useDatabase(`timeline-${Date.now()}-${k++}`)
  resetDeviceId()
  await setCurrentUserId('me')
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  fetchHistory.mockResolvedValue({ entity: 'task', id: 'x', changeSets: [], more: false })
  fetchActivity.mockResolvedValue({ events: [], more: false } as unknown as ActivityPage)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
  document.body.innerHTML = ''
})

const load = async (id: string) => (await db.tasks.get(id)) as Task
/** The timeline's top-level entries, in order: `run:<kind of run>` or `thread:<first words>`. */
const entries = (c: ParentNode) => [...c.querySelectorAll<HTMLElement>('[data-timeline] ol[aria-label="Activity"] > li')].map((li) =>
  li.dataset.thread ? `thread:${li.querySelector('article')?.textContent?.match(/(Looks good|Ship it|Bob here|Hello|Note \d+)/)?.[0] ?? ''}` : `run:${li.querySelector('[data-run]')?.getAttribute('data-run')}`)
const segment = (c: ParentNode, id: string) => c.querySelector<HTMLElement>(`[data-timeline-filter] [data-segment="${id}"]`)!
const at = (days: number) => vi.setSystemTime(MONDAY + days * DAY)

describe('Task timeline', () => {
  it('Comments among changes: created Monday; the thread with its reply; the date change; the composer under it', async () => {
    const id = await createTask({ title: 'Report' })
    at(1)
    const root = await createComment({ taskId: id, body: 'Looks good' })
    at(2)
    await updateTask(id, { due: { date: '2026-10-20' } })
    at(3)
    await createComment({ taskId: id, body: 'Ship it', parentId: typeof root === 'string' ? root : (await db.comments.toArray())[0].id })
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    await waitFor(() => entries(v.container).length === 3, 'three entries')
    expect(entries(v.container)).toEqual(['run:changes', 'thread:Looks good', 'run:changes'])
    const items = [...v.container.querySelectorAll('[data-timeline] ol[aria-label="Activity"] > li')]
    expect(items[0].textContent).toContain('created the task')
    expect(items[1].querySelector('[data-reply]')?.textContent).toContain('Ship it')
    expect(items[2].textContent).toMatch(/due date|rescheduled|date/i)
    // The composer is under the last entry.
    const composer = v.container.querySelector('[data-composer-block]')!
    expect(items[2].compareDocumentPosition(composer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // No "commented" lines: each comment is there once, as its thread.
    expect(v.container.querySelector('[data-run="comment"]')).toBeNull()
    await v.unmount()
  })

  it('A burst of changes: one run that expands to its three events', async () => {
    const id = await createTask({ title: 'Report' })
    at(2)
    await updateTask(id, { title: 'Quarterly report' })
    vi.setSystemTime(MONDAY + 2 * DAY + 30_000)
    await updateTask(id, { due: { date: '2026-10-20' } })
    vi.setSystemTime(MONDAY + 2 * DAY + 90_000)
    await updateTask(id, { priority: 1 })
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    await waitFor(() => entries(v.container).length === 2, 'the creation and the burst')
    const burst = v.container.querySelectorAll('[data-timeline] ol[aria-label="Activity"] > li')[1]
    const toggle = burst.querySelector<HTMLButtonElement>('button[aria-expanded]')!
    expect(toggle.textContent).toContain('renamed the task')
    await click(toggle)
    expect(burst.querySelectorAll('[data-event]')).toHaveLength(3)
    await v.unmount()
  })

  it('Offline: a change and a comment show at the end at once, the change marked pending, and no Show older', async () => {
    vi.stubGlobal('navigator', { ...navigator, onLine: false })
    const id = await createTask({ title: 'Milk' })
    at(1)
    await updateTask(id, { priority: 1 })
    await createComment({ taskId: id, body: 'Hello' })
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    await waitFor(() => entries(v.container).length === 3, 'the entries')
    expect(entries(v.container)).toEqual(['run:changes', 'run:changes', 'thread:Hello'])
    const items = v.container.querySelectorAll('[data-timeline] ol[aria-label="Activity"] > li')
    expect(items[1].textContent).toContain('pending')
    expect(v.container.querySelector('[data-show-older]')).toBeNull()
    await v.unmount()
  })

  it("Bob's comment once, as its thread", async () => {
    const id = await createTask({ title: 'Report' })
    at(1)
    const field = (f: string, value: unknown) => ({ id: `c1-${f}`, entity: 'comment' as const, entityId: 'c1', field: f, value, ts: Date.now(), device: 'bobs-phone' })
    await applyOps([field('task_id', id), field('author_id', 'bob'), field('body', 'Bob here'), field('created_at', Date.now()), field('mentions', [])], { actor: 'bob' })
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    await waitFor(() => entries(v.container).includes('thread:Bob here'), 'the thread')
    expect(entries(v.container)).toEqual(['run:changes', 'thread:Bob here'])
    expect(v.container.querySelector('[data-run="comment"]')).toBeNull()
    await v.unmount()
  })

  it('Older entries: "Show older" at the top loads earlier changes above the first entry', async () => {
    fetchActivity.mockReset()
    // A task whose creation is older than what this device holds (made before the activity log, or synced in).
    const id = await createTask({ title: 'Report' })
    await db.activity.clear()
    const older: ActivityEvent = { id: 'old1', kind: 'edited', actor: 'me', entity: 'task', entityId: id, taskId: id, ts: MONDAY - 30 * DAY, opIds: ['oldop'], changes: [{ field: 'title', from: 'Old', to: 'Report' }] }
    fetchActivity.mockResolvedValueOnce({ events: [older], more: false } as unknown as ActivityPage)
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    await waitFor(() => !!v.container.querySelector('[data-show-older]'), 'Show older')
    const list = v.container.querySelector('[data-timeline] ol[aria-label="Activity"]')!
    expect(v.container.querySelector('[data-show-older]')!.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await click(v.container.querySelector('[data-show-older]')!)
    await waitFor(() => entries(v.container).length === 1, 'the older entry')
    expect(fetchActivity).toHaveBeenCalledWith('task', id, undefined)
    expect(list.querySelector('li')!.textContent).toContain('changed the title')
    expect(v.container.querySelector('[data-show-older]')).toBeNull()
    await v.unmount()
  })

  it('a task whose creation is on this device offers nothing older', async () => {
    const id = await createTask({ title: 'Report' })
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    await waitFor(() => entries(v.container).length === 1, 'the creation')
    expect(v.container.querySelector('[data-show-older]')).toBeNull()
    expect(segment(v.container, 'comments').textContent).toBe('Comments')
    await v.unmount()
  })
})

describe('Timeline filter', () => {
  it('Comments only: the threads alone, with the composer; another task opened on this device shows Comments too', async () => {
    const a = await createTask({ title: 'A' })
    const b = await createTask({ title: 'B' })
    for (let i = 1; i <= 4; i++) await createComment({ taskId: a, body: `Note ${i}` })
    await updateTask(a, { priority: 2 })
    const v = await render(<TaskTimeline task={await load(a)} userId="me" readOnly={false} />)
    await waitFor(() => segment(v.container, 'comments')?.textContent === 'Comments4', 'the count')
    expect(v.container.querySelector('[data-timeline] h2')!.textContent).toBe('Activity')
    expect(segment(v.container, 'all').getAttribute('aria-checked')).toBe('true')
    await click(segment(v.container, 'comments'))
    await waitFor(() => !v.container.querySelector('[data-run]'), 'the changes gone')
    expect(v.container.querySelectorAll('[data-thread]')).toHaveLength(4)
    expect(v.container.querySelector('[data-composer-block]')).not.toBeNull()
    expect(localStorage.getItem(TIMELINE_KEY)).toBe('comments')
    await v.unmount()
    const next = await render(<TaskTimeline task={await load(b)} userId="me" readOnly={false} />)
    await waitFor(() => !!segment(next.container, 'comments'), 'the filter')
    expect(segment(next.container, 'comments').getAttribute('aria-checked')).toBe('true')
    expect(next.container.querySelector('[data-comments-empty]')).not.toBeNull()
    await next.unmount()
  })

  it('By keyboard: the right arrow chooses Comments, named "Comments, 4 comments"', async () => {
    const id = await createTask({ title: 'A' })
    for (let i = 1; i <= 4; i++) await createComment({ taskId: id, body: `Note ${i}` })
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    await waitFor(() => segment(v.container, 'comments')?.textContent === 'Comments4', 'the count')
    const all = segment(v.container, 'all')
    expect(all.tabIndex).toBe(0)
    all.focus()
    await key(all, 'ArrowRight')
    const comments = segment(v.container, 'comments')
    expect(document.activeElement).toBe(comments)
    expect(comments.getAttribute('aria-checked')).toBe('true')
    expect(comments.getAttribute('aria-label')).toBe('Comments, 4 comments')
    expect(comments.closest('[role="radiogroup"]')).not.toBeNull()
    await v.unmount()
  })

  it('a stored comments tab becomes the Comments filter, then the key is gone', () => {
    localStorage.setItem(OLD_TAB_KEY, 'comments')
    expect(readTimelineFilter()).toBe('comments')
    expect(localStorage.getItem(OLD_TAB_KEY)).toBeNull()
    expect(localStorage.getItem(TIMELINE_KEY)).toBe('comments')
    localStorage.clear()
    for (const old of ['activity', 'history', 'time']) {
      localStorage.setItem(OLD_TAB_KEY, old)
      expect(readTimelineFilter()).toBe('all')
      expect(localStorage.getItem(OLD_TAB_KEY)).toBeNull()
      localStorage.clear()
    }
    // A filter already chosen wins over an old tab.
    localStorage.setItem(TIMELINE_KEY, 'all')
    localStorage.setItem(OLD_TAB_KEY, 'comments')
    expect(readTimelineFilter()).toBe('all')
    expect(localStorage.getItem(OLD_TAB_KEY)).toBeNull()
  })

  it('falls back to All when storage holds junk or is unreadable', () => {
    localStorage.setItem(TIMELINE_KEY, 'nonsense')
    expect(readTimelineFilter()).toBe('all')
    vi.stubGlobal('localStorage', { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') }, removeItem() { throw new Error('denied') } })
    expect(readTimelineFilter()).toBe('all')
  })

  it('Pinned while reading: the bar is sticky, a filter change never scrolls into view, and a pinned bar keeps its place', async () => {
    const spy = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
    const id = await createTask({ title: 'A' })
    // A scroller around the section, with the section scrolled above its top and the bar stuck at 0.
    const scroller = document.createElement('div')
    scroller.style.overflowY = 'auto'
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => 600 })
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, get: () => 2000 })
    scroller.getBoundingClientRect = () => ({ top: 0, left: 0, right: 400, bottom: 600, width: 400, height: 600, x: 0, y: 0, toJSON() {} })
    document.body.append(scroller)
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    scroller.append(v.container)
    await waitFor(() => !!v.container.querySelector('[data-timeline-bar]'), 'the bar')
    const section = v.container.querySelector<HTMLElement>('[data-timeline]')!
    const bar = section.querySelector<HTMLElement>('[data-timeline-bar]')!
    expect(bar.className).toContain('sticky')
    section.getBoundingClientRect = () => ({ top: -500, left: 0, right: 400, bottom: 100, width: 400, height: 600, x: 0, y: -500, toJSON() {} })
    bar.getBoundingClientRect = () => ({ top: 0, left: 0, right: 400, bottom: 40, width: 400, height: 40, x: 0, y: 0, toJSON() {} })
    Object.defineProperty(bar, 'offsetHeight', { configurable: true, get: () => 40 })
    scroller.scrollTop = 800
    await click(segment(v.container, 'comments'))
    const list = bar.nextElementSibling as HTMLElement
    await waitFor(() => list.style.minHeight === '560px', 'the list held')
    expect(list.style.minHeight).toBe('560px')
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
    await v.unmount()
    scroller.remove()
  })
})

describe('Shift+C', () => {
  it('focuses the composer; typed into a text field it does nothing', async () => {
    const id = await createTask({ title: 'A' })
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    await waitFor(() => !!v.container.querySelector('[data-timeline-bar]'), 'the timeline')
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
    await key(input, 'C', { shiftKey: true })
    expect(document.activeElement).toBe(input)
    input.remove()
    await key(document.body, 'C', { shiftKey: true })
    await waitFor(() => document.activeElement?.id === 'comment-composer', 'the composer focused')
    await v.unmount()
  })

  it('Shortcut to the composer: Version history open, Shift+C closes it and focuses the composer', async () => {
    const id = await createTask({ title: 'A' })
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    await waitFor(() => !!v.container.querySelector('[data-timeline-bar]'), 'the timeline')
    await act(async () => { showTaskDialog(id, 'history') })
    await waitFor(() => !!document.querySelector('[data-task-dialog="history"]'), 'Version history')
    await key(document.body, 'C', { shiftKey: true })
    await waitFor(() => !document.querySelector('[data-task-dialog="history"]') && document.activeElement?.id === 'comment-composer', 'closed, the composer focused')
    await v.unmount()
  })
})

describe('Version history and Time entries', () => {
  const set = (ts: number, changes: { field: string; from?: unknown; to?: unknown }[]): ChangeSet =>
    ({ ts, device: 'phone', userId: 'me', changes: changes.map((c, i) => ({ opId: `op${ts}-${i}`, from: null, to: null, ...c })) })

  it('Restore from Version history: the title comes back and the dialog closes', async () => {
    const id = await createTask({ title: 'Now' })
    const old = set(MONDAY - DAY, [{ field: 'title', from: 'Was', to: 'Then' }])
    fetchHistory.mockResolvedValue({ entity: 'task', id, changeSets: [old], more: false })
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    await waitFor(() => !!v.container.querySelector('[data-timeline-bar]'), 'the timeline')
    await act(async () => { showTaskDialog(id, 'history') })
    const dialog = () => document.querySelector<HTMLElement>('[data-task-dialog="history"]')
    await waitFor(() => !!dialog()?.querySelector('[data-version] button[aria-expanded]'), 'the versions')
    await click(dialog()!.querySelector('[data-version] button[aria-expanded]')!)
    await click([...dialog()!.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Restore this version')!)
    const confirm = document.querySelector('[data-testid="confirm-dialog"]')!
    await click([...confirm.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Restore')!)
    await waitFor(async () => (await load(id)).title === 'Then', 'the title restored')
    await waitFor(() => !dialog(), 'the dialog closed')
    await v.unmount()
  })

  it('openTaskTime opens the task with Time entries, once; a view already showing it opens them at once', async () => {
    const a = await createTask({ title: 'A' })
    const b = await createTask({ title: 'B' })
    await act(async () => { openTaskTime(a) })
    expect(location.pathname).toBe(`/task/${a}`)
    const opened = await render(<TaskTimeline task={await load(a)} userId="me" readOnly={false} />)
    await waitFor(() => !!document.querySelector('[data-task-dialog="time"]'), 'Time entries')
    await opened.unmount()
    // The next open of that task is a normal one.
    const again = await render(<TaskTimeline task={await load(a)} userId="me" readOnly={false} />)
    await waitFor(() => !!again.container.querySelector('[data-timeline-bar]'), 'the timeline')
    expect(document.querySelector('[data-task-dialog="time"]')).toBeNull()
    await again.unmount()
    // Asked for a task whose view never mounted, then another open: the request is gone.
    await act(async () => { openTaskTime(a) })
    await act(async () => { openTaskPanel(b) })
    const later = await render(<TaskTimeline task={await load(a)} userId="me" readOnly={false} />)
    await waitFor(() => !!later.container.querySelector('[data-timeline-bar]'), 'the timeline')
    expect(document.querySelector('[data-task-dialog="time"]')).toBeNull()
    await later.unmount()
  })

  it('a request is taken only by the view of its task', async () => {
    const a = await createTask({ title: 'A' })
    const b = await createTask({ title: 'B' })
    const both = await render(<><div data-area="a"><TaskTimeline task={await load(a)} userId="me" readOnly={false} /></div><div data-area="b"><TaskTimeline task={await load(b)} userId="me" readOnly={false} /></div></>)
    await waitFor(() => both.container.querySelectorAll('[data-timeline-bar]').length === 2, 'both')
    await act(async () => { showTaskDialog(b, 'time') })
    await waitFor(() => document.querySelectorAll('[data-task-dialog="time"]').length === 1, 'one dialog')
    expect(document.querySelectorAll('[data-task-dialog]')).toHaveLength(1)
    await both.unmount()
  })

  it('Time entries: 45m logged on a task without tracked time adds one entry', async () => {
    const id = await createTask({ title: 'A' })
    const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
    await waitFor(() => !!v.container.querySelector('[data-timeline-bar]'), 'the timeline')
    await act(async () => { showTaskDialog(id, 'time') })
    const dialog = () => document.querySelector<HTMLElement>('[data-task-dialog="time"]')
    await waitFor(() => !!dialog()?.querySelector('[data-time-tab]'), 'Time entries')
    await click(dialog()!.querySelector<HTMLElement>('[data-time-add-open]')!)
    await type(dialog()!.querySelector<HTMLInputElement>('[data-time-duration]')!, '45m')
    await click([...dialog()!.querySelectorAll('button')].find((b) => b.textContent === 'Save')!)
    await waitFor(async () => (await db.timeEntries.count()) === 1, 'one entry')
    const [entry] = await db.timeEntries.toArray()
    expect(entry.ended_at! - entry.started_at).toBe(45 * 60_000)
    await v.unmount()
  })

  it('Time tracking off: no Time entries, even when asked for', async () => {
    off.add('time-tracking')
    try {
      const id = await createTask({ title: 'A' })
      const v = await render(<TaskTimeline task={await load(id)} userId="me" readOnly={false} />)
      await waitFor(() => !!v.container.querySelector('[data-timeline-bar]'), 'the timeline')
      await act(async () => { showTaskDialog(id, 'time') })
      expect(document.querySelector('[data-task-dialog="time"]')).toBeNull()
      await v.unmount()
    } finally { off.delete('time-tracking') }
  })
})
