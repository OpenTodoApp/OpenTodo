// @vitest-environment happy-dom
// Time tracking in the lists and the shell (OpenSpec change time-tracking, tasks
// 3.2, 3.3 and 5.2): the tracked figure on rows, the `y` key, Today's totals and
// the running indicator.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { applyOps, createTask, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import { logTime, startTracking } from '../lib/timeEntries'
import type { Task } from '../lib/types'
import { click, flush, key, render, spokenText, visibleText, minWidthPx, waitFor } from '../ui/test-utils'
import { resetTaskPage, TaskPageHost } from './taskPage.testkit'
import { resetPanel } from './panel'
import { TaskListView } from './TaskListView'
import { TaskRow } from './TaskRow'
import { TrackingIndicator, TrackingPill } from './TrackingIndicator'
import { navigate } from './router'
import { breakSession, pauseSession, startSession } from '../lib/focus/session'
import { BreakReminder } from './focus/BreakReminder'
import { readFocus, writeFocus } from '../lib/focus/state'
import { FOCUS_DEFAULTS } from '../lib/focus/prefs'
import { TriageView } from './TriageView'

let n = 0
const NOW = new Date(2026, 9, 14, 12, 0)
const original = window.matchMedia
let width = 1280
beforeEach(async () => {
  resetTaskPage()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  useDatabase(`tracking-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
  width = 1280
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= width, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
})
afterEach(() => {
  vi.useRealTimers()
  window.matchMedia = original
  resetPanel()
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
})


const task = (over: Partial<Task>): Task => ({
  id: 't', title: 'Task', description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0,
  created_at: 0, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null, assignee_id: null, _clock: {}, ...over,
} as Task)
const noop = () => {}

describe('Chip with tracked and estimate (task-list-presentation)', () => {
  it('one item reads 35m / 1h in the line, spoken as minutes tracked of the estimate (rows-v2 D4)', async () => {
    const r = await render(<ul><TaskRow task={task({ estimate_minutes: 60 })} tracked={35} selected={false} showProject={false} onToggle={noop} onOpen={noop} /></ul>)
    const chips = r.container.querySelectorAll('[data-estimate]')
    expect(chips).toHaveLength(1)
    expect(chips[0].closest('[data-row-meta]')).toBeTruthy()
    expect(visibleText(chips[0])).toBe('35m / 1h')
    expect(spokenText(chips[0])).toContain('35 minutes tracked of 1 hour estimated')
    expect(r.container.querySelector('[data-row-counts]')).toBeNull()
  })

  it('over the estimate only the tracked figure is in the danger tone; equal is not over (#3010)', async () => {
    const over = await render(<ul><TaskRow task={task({ estimate_minutes: 5 })} tracked={22} selected={false} showProject={false} onToggle={noop} onOpen={noop} /></ul>)
    const chip = over.container.querySelector('[data-estimate]')!
    expect(visibleText(chip)).toBe('22m / 5m')
    const red = chip.querySelector('[data-over]')!
    expect(red.textContent).toBe('22m')
    expect(red.className).toContain('text-danger')
    expect(chip.querySelectorAll('.text-danger')).toHaveLength(1)
    await over.unmount()
    const equal = await render(<ul><TaskRow task={task({ estimate_minutes: 22 })} tracked={22} selected={false} showProject={false} onToggle={noop} onOpen={noop} /></ul>)
    expect(visibleText(equal.container.querySelector('[data-estimate]')!)).toBe('22m / 22m')
    expect(equal.container.querySelector('[data-over], .text-danger')).toBeNull()
  })

  it('without an estimate: 35m tracked', async () => {
    const r = await render(<ul><TaskRow task={task({})} tracked={35} selected={false} showProject={false} onToggle={noop} onOpen={noop} /></ul>)
    expect(visibleText(r.container.querySelector('[data-tracked]')!)).toBe('35m tracked')
  })

  it('a row without entries keeps the plain estimate', async () => {
    const r = await render(<ul><TaskRow task={task({ estimate_minutes: 60 })} selected={false} showProject={false} onToggle={noop} onOpen={noop} /></ul>)
    expect(visibleText(r.container.querySelector('[data-estimate]')!)).toBe('1h')
  })
})

describe('the y key in Today (time-tracking "Start and stop from the web app")', () => {
  it('Keyboard start: y starts an entry, the chip reads 0m / 1h and the indicator names the task; y again stops it', async () => {
    const id = await createTask({ title: 'Write the report', due: { date: '2026-10-14' }, estimate_minutes: 60 })
    const r = await render(<><TaskListView route={{ view: 'today' }} /><TrackingIndicator /><TaskPageHost /></>)
    await waitFor(() => r.container.textContent!.includes('Write the report'))
    await key(document.body, 'j')
    await key(document.body, 'y')
    await waitFor(() => !!r.container.querySelector('[data-tracking-indicator]'))
    const entries = await db.timeEntries.where('task_id').equals(id).toArray()
    expect(entries).toHaveLength(1)
    expect(entries[0].ended_at).toBeNull()
    expect(visibleText(r.container.querySelector('[data-tracking-text]')!)).toBe('0m · Write the report')
    await waitFor(() => !!r.container.querySelector('[data-row-counts] [data-tracked]') || !!r.container.querySelector('[data-tracked]'))
    expect(visibleText((r.container.querySelector('[data-row-counts] [data-tracked]') ?? r.container.querySelector('[data-tracked]'))!)).toBe('0m / 1h')
    expect(r.container.querySelector('[data-tracking-announcer]')!.textContent).toBe('Tracking time on Write the report')
    // Keyboard stop.
    await key(document.body, 'y')
    await waitFor(() => !r.container.querySelector('[data-tracking-indicator]'))
    expect((await db.timeEntries.get(entries[0].id))!.ended_at).toBe(NOW.getTime())
    expect(r.container.querySelector('[data-tracking-announcer]')!.textContent).toBe('Tracking stopped')
  })

  it('Today totals: the header reads planned and tracked, counting only entries that started today', async () => {
    const a = await createTask({ title: 'Plan', due: { date: '2026-10-14' }, estimate_minutes: 120 })
    await createTask({ title: 'Call', due: { date: '2026-10-14' }, estimate_minutes: 60 })
    await logTime(a, new Date(2026, 9, 13, 23, 30).getTime(), new Date(2026, 9, 13, 23, 59).getTime())
    await logTime(a, new Date(2026, 9, 14, 9, 0).getTime(), new Date(2026, 9, 14, 10, 20).getTime())
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    // The header reads "0m tracked" until the entries have loaded: wait for the figure itself.
    await waitFor(() => !!r.container.querySelector('[data-page-meta]')?.textContent?.includes('1h 20m tracked'), 'the tracked figure')
    expect(r.container.querySelector('[data-page-meta]')!.textContent).toContain('3h planned · 1h 20m tracked')
  })

  it("Today's tracked total is a link to Statistics on Today; the planned half stays text (statistics-time-entries D7)", async () => {
    const a = await createTask({ title: 'Plan', due: { date: '2026-10-14' }, estimate_minutes: 180 })
    await logTime(a, new Date(2026, 9, 14, 9, 0).getTime(), new Date(2026, 9, 14, 10, 20).getTime())
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => !!r.container.querySelector('[data-page-meta] [data-tracked-link]'), 'the link')
    const link = r.container.querySelector<HTMLAnchorElement>('[data-page-meta] [data-tracked-link]')!
    expect(r.container.querySelector('[data-page-meta]')!.textContent).toContain('3h planned · 1h 20m tracked')
    expect(link.textContent).toBe('1h 20m tracked')
    expect(link.getAttribute('href')).toBe('/stats?period=today')
    expect(link.className).toContain('lead-link')
    expect(r.container.querySelectorAll('[data-page-meta] a')).toHaveLength(1)
    await click(link)
    expect(location.pathname + location.search).toBe('/stats?period=today')
    await r.unmount()
  })

  it('No link while nothing is tracked today', async () => {
    await createTask({ title: 'Plan', due: { date: '2026-10-14' }, estimate_minutes: 180 })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => !!r.container.querySelector('[data-page-meta]')?.textContent?.includes('3h planned'), 'the planned figure')
    expect(r.container.querySelector('[data-tracked-link]')).toBeNull()
    await r.unmount()
  })

  it('Triage keeps its key: y parks the task in Someday and starts no entry', async () => {
    const id = await createTask({ title: 'Inbox thing' })
    const r = await render(<TriageView />)
    await waitFor(() => r.container.textContent!.includes('Inbox thing'))
    await key(document.body, 'y')
    await waitFor(() => r.container.textContent!.includes('Inbox') && true)
    await waitFor(async () => (await db.tasks.get(id))!.start === 'someday', 'parked in Someday')
    expect((await db.tasks.get(id))!.start).toBe('someday')
    expect(await db.timeEntries.count()).toBe(0)
  })
})

describe('the running indicator', () => {
  it('Indicator on a desktop: 1:05 · the title, Stop, and activation opens the task', async () => {
    const id = await createTask({ title: 'Write the report' })
    await startTracking(id, { now: NOW.getTime() - 65 * 60000 })
    const r = await render(<><TrackingIndicator /><TaskPageHost /></>)
    await waitFor(() => !!r.container.querySelector('[data-tracking-text]'))
    expect(visibleText(r.container.querySelector('[data-tracking-text]')!)).toBe('1:05 · Write the report')
    const open = r.container.querySelector<HTMLButtonElement>('[data-tracking-open]')!
    expect(open.getAttribute('aria-label')).toBe('Tracking 1:05 · Write the report')
    await click(open)
    await waitFor(() => !!document.querySelector('[data-task-title]'))
    await click(r.container.querySelector('[data-tracking-stop]')!)
    await waitFor(() => !r.container.querySelector('[data-tracking-indicator]'))
  })

  it('Indicator on a phone: the bar shows the time; the sheet has the title, Open and Stop', async () => {
    width = 390
    const id = await createTask({ title: 'Write the report' })
    await startTracking(id, { now: NOW.getTime() - 65 * 60000 })
    const r = await render(<TrackingPill />)
    await waitFor(() => !!r.container.querySelector('[data-tracking-pill]'))
    expect(visibleText(r.container.querySelector('[data-tracking-pill]')!)).toBe('1:05')
    await click(r.container.querySelector('[data-tracking-pill]')!)
    const sheet = document.querySelector('[data-testid="tracking-sheet"]')!
    expect(sheet.getAttribute('data-placement')).toBe('sheet')
    expect(sheet.textContent).toContain('Write the report')
    const stop = [...sheet.querySelectorAll('button')].find((b) => b.textContent === 'Stop tracking')!
    await click(stop)
    await waitFor(() => !r.container.querySelector('[data-tracking-pill]'))
  })

  it('Back to a running Focus session (focus-timer-shortcut): the pill keeps its text, is named for Focus and opens it', async () => {
    navigate({ view: 'today' }, { replace: true })
    const id = await createTask({ title: 'Write the report' })
    await startSession(id, FOCUS_DEFAULTS, NOW.getTime() - 5 * 60000)
    const r = await render(<><TrackingIndicator /><TaskPageHost /></>)
    await waitFor(() => !!r.container.querySelector('[data-tracking-text]'))
    expect(visibleText(r.container.querySelector('[data-tracking-text]')!)).toBe('5m · Write the report')
    const open = r.container.querySelector<HTMLButtonElement>('[data-tracking-open]')!
    expect(open.tagName).toBe('BUTTON')
    expect(open.getAttribute('aria-label')).toBe('Go to Focus: 5m · Write the report')
    await click(open)
    await waitFor(() => location.pathname === '/focus', 'the Focus screen')
    expect(document.querySelector('[data-task-title]')).toBeNull()
    await click(r.container.querySelector('[data-tracking-stop]')!)
    await waitFor(() => !r.container.querySelector('[data-tracking-indicator]'))
  })

  it('Back to Focus on a phone: the bar goes to Focus without the sheet', async () => {
    width = 390
    navigate({ view: 'today' }, { replace: true })
    const id = await createTask({ title: 'Write the report' })
    await startSession(id, FOCUS_DEFAULTS, NOW.getTime() - 5 * 60000)
    const r = await render(<TrackingPill />)
    await waitFor(() => r.container.querySelector('[data-tracking-pill]')?.getAttribute('aria-label') === 'Go to Focus: 5m · Write the report')
    const pill = r.container.querySelector<HTMLButtonElement>('[data-tracking-pill]')!
    expect(pill.hasAttribute('aria-haspopup')).toBe(false)
    await click(pill)
    await waitFor(() => location.pathname === '/focus', 'the Focus screen')
    expect(document.querySelector('[data-testid="tracking-sheet"]')).toBeNull()
  })

  it('Icon rail of a Focus session: the menu offers Go to Focus', async () => {
    navigate({ view: 'today' }, { replace: true })
    const id = await createTask({ title: 'Write the report' })
    await startSession(id, FOCUS_DEFAULTS, NOW.getTime() - 5 * 60000)
    const r = await render(<TrackingIndicator collapsed />)
    await waitFor(() => !!r.container.querySelector('[data-tracking-open]'))
    // The rail's trigger opens a menu, so it keeps the tracking name.
    expect(r.container.querySelector('[data-tracking-open]')!.getAttribute('aria-label')).toBe('Tracking 5m · Write the report')
    await click(r.container.querySelector('[data-tracking-open]')!)
    const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    await waitFor(() => items().some((x) => x.textContent?.includes('Go to Focus')), 'the menu')
    expect(items().some((x) => x.textContent?.includes('Open the tracked task'))).toBe(false)
    await click(items().find((x) => x.textContent?.includes('Go to Focus'))!)
    await waitFor(() => location.pathname === '/focus', 'the Focus screen')
  })

  // Entries that are not the running Focus stretch on the task keep opening the task.
  const opensTheTask = async () => {
    navigate({ view: 'today' }, { replace: true })
    const r = await render(<><TrackingIndicator /><TaskPageHost /></>)
    await waitFor(() => !!r.container.querySelector('[data-tracking-open]'))
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- the Focus row is read live; give a wrong name time to show
    await flush(60)
    const open = r.container.querySelector<HTMLButtonElement>('[data-tracking-open]')!
    expect(open.getAttribute('aria-label')).toBe('Tracking 0m · Write the report')
    await click(open)
    await waitFor(() => !!document.querySelector('[data-task-title]'))
    expect(location.pathname.startsWith('/focus')).toBe(false)
  }

  it('A paused Focus session: tracking the same task opens the task', async () => {
    const id = await createTask({ title: 'Write the report' })
    await startSession(id, FOCUS_DEFAULTS, NOW.getTime() - 5 * 60000)
    await pauseSession(NOW.getTime() - 60000)
    await startTracking(id, { now: NOW.getTime() })
    await opensTheTask()
  })

  it('A Focus break: tracking the same task opens the task', async () => {
    const id = await createTask({ title: 'Write the report' })
    await startSession(id, FOCUS_DEFAULTS, NOW.getTime() - 5 * 60000)
    await breakSession(FOCUS_DEFAULTS, NOW.getTime() - 60000)
    expect((await readFocus())!.phase).toBe('break')
    await startTracking(id, { now: NOW.getTime() })
    await opensTheTask()
  })

  it('A Focus stretch recording another entry on the same task: the running entry opens the task', async () => {
    const id = await createTask({ title: 'Write the report' })
    // The session's own entry runs, but the session names another one.
    const s = await startSession(id, FOCUS_DEFAULTS, NOW.getTime())
    await writeFocus({ ...s, entryId: 'another-entry' }, { local: true })
    await opensTheTask()
  })

  it('Nothing running: no tracking control', async () => {
    const r = await render(<><TrackingIndicator /><TrackingPill /></>)
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- nothing running renders nothing before and after the read; give a wrong control time to show
    await flush(60)
    expect(r.container.querySelector('[data-tracking-indicator], [data-tracking-pill]')).toBeNull()
  })

  it('Stopped on another device: a remote ended_at removes it without a reload, with one announcement each way', async () => {
    const id = await createTask({ title: 'Write the report' })
    const r = await render(<TrackingIndicator />)
    const announcer = () => r.container.querySelector('[data-tracking-announcer]')!.textContent
    expect(announcer()).toBe('')
    const entry = await startTracking(id, { now: NOW.getTime() - 10 * 60000 })
    await waitFor(() => !!r.container.querySelector('[data-tracking-indicator]'))
    expect(announcer()).toBe('Tracking time on Write the report')
    await applyOps([{ id: 'remote-stop', entity: 'time_entry', entityId: entry, field: 'ended_at', value: NOW.getTime(), ts: Date.now() + 10_000_000, device: 'phone' }])
    await waitFor(() => !r.container.querySelector('[data-tracking-indicator]'))
    // The announcement follows the render that removes the indicator (an effect).
    await waitFor(() => announcer() !== 'Tracking time on Write the report')
    expect(announcer()).toBe('Tracking stopped')
  })
})

describe('a Focus break in the running indicator (focus-break-visible)', () => {
  // A 5 minute short break that started 28 seconds ago: 4:32 left.
  const onBreak = async () => {
    const id = await createTask({ title: 'Write the report' })
    await startSession(id, FOCUS_DEFAULTS, NOW.getTime() - 10 * 60000)
    await breakSession(FOCUS_DEFAULTS, NOW.getTime() - 28_000)
    expect((await readFocus())!.phase).toBe('break')
    return id
  }

  it('Break elsewhere: the footer pill reads Break 4:32, named for Focus in minutes, and its body opens the Focus screen', async () => {
    navigate({ view: 'today' }, { replace: true })
    await onBreak()
    const r = await render(<TrackingIndicator />)
    await waitFor(() => !!r.container.querySelector('[data-break-text]'), 'the break pill')
    expect(visibleText(r.container.querySelector('[data-break-text]')!)).toBe('Break 4:32')
    expect(r.container.querySelector('[data-tracking-indicator]')).toBeNull()
    const open = r.container.querySelector<HTMLButtonElement>('[data-break-open]')!
    // The name changes once a minute; the ticking seconds are only in the hidden text.
    expect(open.getAttribute('aria-label')).toBe('Go to Focus: Break · 5 min')
    expect(r.container.querySelector('[data-break-end]')!.getAttribute('aria-label')).toBe('End the break')
    await click(open)
    await waitFor(() => location.pathname === '/focus', 'the Focus screen')
    // The Focus screen shows the break itself, so the pill gives way there.
    await waitFor(() => !r.container.querySelector('[data-break-pill]'), 'no pill on Focus')
    expect((await readFocus())!.phase).toBe('break')
  })

  it('End the break from the pill: the break ends as on the Focus screen, with its done state and no new session', async () => {
    navigate({ view: 'today' }, { replace: true })
    await onBreak()
    const r = await render(<TrackingIndicator />)
    await waitFor(() => !!r.container.querySelector('[data-break-end]'), 'the break pill')
    await click(r.container.querySelector('[data-break-end]')!)
    await waitFor(() => !r.container.querySelector('[data-break-pill]'), 'the pill goes')
    const s = (await readFocus())!
    expect(s.phase).toBe('done')
    expect(s.ended?.kind).toBe('break')
    expect((await db.timeEntries.toArray()).every((e) => e.ended_at !== null)).toBe(true)
    expect(location.pathname).toBe('/today')
  })

  it('Icon rail: the time alone, with Go to Focus and End the break in its menu', async () => {
    navigate({ view: 'today' }, { replace: true })
    await onBreak()
    const r = await render(<TrackingIndicator collapsed />)
    await waitFor(() => !!r.container.querySelector('[data-break-open]'), 'the rail control')
    expect(visibleText(r.container.querySelector('[data-break-text]')!)).toBe('4:32')
    expect(r.container.querySelector('[data-break-open]')!.getAttribute('aria-label')).toBe('Focus')
    await click(r.container.querySelector('[data-break-open]')!)
    const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    await waitFor(() => items().some((x) => x.textContent?.includes('End the break')), 'the menu')
    expect(items().some((x) => x.textContent?.includes('Go to Focus'))).toBe(true)
    await click(items().find((x) => x.textContent?.includes('End the break'))!)
    await waitFor(async () => (await readFocus())!.phase === 'done', 'the break ended')
  })

  it('Break on a phone: the bar reads Break 4:32 and opens the Focus screen', async () => {
    width = 390
    navigate({ view: 'today' }, { replace: true })
    await onBreak()
    const r = await render(<TrackingPill />)
    await waitFor(() => !!r.container.querySelector('[data-break-pill]'), 'the bar pill')
    const pill = r.container.querySelector<HTMLButtonElement>('[data-break-pill]')!
    expect(visibleText(pill)).toBe('Break 4:32')
    expect(pill.getAttribute('aria-label')).toBe('Go to Focus: Break · 5 min')
    await click(pill)
    await waitFor(() => location.pathname === '/focus', 'the Focus screen')
    expect(document.querySelector('[data-testid="tracking-sheet"]')).toBeNull()
  })

  it('A break that runs out on another screen: the pill goes, and nothing starts on its own', async () => {
    navigate({ view: 'today' }, { replace: true })
    await onBreak()
    const r = await render(<><BreakReminder /><TrackingIndicator /></>)
    await waitFor(() => visibleText(r.container.querySelector('[data-break-text]') ?? document.body) === 'Break 4:32', 'the break pill')
    vi.setSystemTime(NOW.getTime() + 5 * 60000)
    window.dispatchEvent(new Event('focus'))
    await waitFor(() => !r.container.querySelector('[data-break-pill]'), 'the pill goes')
    const s = (await readFocus())!
    expect(s.phase).toBe('done')
    expect(s.ended?.kind).toBe('break')
    expect(r.container.querySelector('[data-tracking-indicator]')).toBeNull()
  })

  it('A paused break: the pill reads Break paused 4:32 and holds still', async () => {
    navigate({ view: 'today' }, { replace: true })
    await onBreak()
    await pauseSession(NOW.getTime())
    const r = await render(<TrackingIndicator />)
    await waitFor(() => !!r.container.querySelector('[data-break-text]'), 'the break pill')
    expect(visibleText(r.container.querySelector('[data-break-text]')!)).toBe('Break paused 4:32')
    expect(r.container.querySelector('[data-break-open]')!.getAttribute('aria-label')).toBe('Go to Focus: Break · 5 min · Paused')
    vi.setSystemTime(NOW.getTime() + 2 * 60000)
    window.dispatchEvent(new Event('focus'))
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- a paused break shows no change; give a wrong tick time to show
    await flush(60)
    expect(visibleText(r.container.querySelector('[data-break-text]')!)).toBe('Break paused 4:32')
  })

  it('A tracked entry during the break keeps its own pill', async () => {
    navigate({ view: 'today' }, { replace: true })
    const id = await onBreak()
    await startTracking(id, { now: NOW.getTime() })
    const r = await render(<TrackingIndicator />)
    await waitFor(() => !!r.container.querySelector('[data-tracking-indicator]'), 'the entry pill')
    expect(r.container.querySelector('[data-break-pill]')).toBeNull()
  })
})
