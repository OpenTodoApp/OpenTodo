// @vitest-environment happy-dom
// The Focus screen in the shell (OpenSpec change focus-mode, tasks 4.2-4.4): the
// task it shows and how it moves on, the session keys, leaving and coming back,
// typing, the menu, the announcements and the done state's focus.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { applyOps, createTask, mutate, resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { readFocus } from '../../lib/focus/state'
import type { Op, User } from '../../lib/types'
import { click, flush, key, render, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { navigate, parseRoute, routePath } from '../router'
import { Shell } from '../Shell'
import { setDateTime } from '../../lib/dates'
import { FocusDetails, setFocusDetailsOpen } from './FocusParts'
import { writeFocus } from '../../lib/focus/state'
import { FOCUS_DEFAULTS } from '../../lib/focus/prefs'
import { idleState, start } from '../../lib/focus/timer'
import { setShortcutHints } from '../../lib/shortcutHints'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const T0 = new Date(2026, 9, 14, 9, 0).getTime()
const MIN = 60_000
const TODAY = '2026-10-14'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0)
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  await setCurrentUserId('u1')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  navigate({ view: 'inbox' }, { replace: true })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const shownTask = () => q('[data-focus-task] h2')?.textContent
const clock = () => q('[data-focus-clock]')?.textContent
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim().startsWith(text))
/** Move the fake clock and let the screen re-read it (it does on focus and when the tab is shown). */
async function advance(ms: number) {
  vi.setSystemTime(Date.now() + ms)
  window.dispatchEvent(new Event('focus'))
  await flush()
}
async function focusList(...titles: string[]) {
  const ids: string[] = []
  for (const title of titles) ids.push(await createTask({ title }))
  await mutate('review', 'me', { focus_date: TODAY, focus: ids.join(',') })
  return ids
}
async function shell(route: Parameters<typeof navigate>[0] = { view: 'focus' }) {
  navigate(route)
  return render(<Shell user={user} onLogout={() => {}} />)
}

describe('the route', () => {
  it('parses and prints /focus and /focus/<id>', () => {
    expect(parseRoute('/focus')).toEqual({ view: 'focus' })
    expect(parseRoute('/focus/abc')).toEqual({ view: 'focus', id: 'abc' })
    expect(routePath({ view: 'focus', id: 'abc' })).toBe('/focus/abc')
    expect(routePath({ view: 'focus' })).toBe('/focus')
  })
})

describe('task selection', () => {
  it('Open from a task: "Focus on this task" opens /focus/<id> with the next subtask on the stage, the notes behind "Notes and subtasks" and a session running (focus-everywhere D2)', async () => {
    const id = await createTask({ title: 'Write the report', description: 'Outline first' })
    await createTask({ title: 'Collect the numbers', parent_id: id })
    const r = await shell({ view: 'task', id })
    await waitFor(() => !!q('button[aria-label="Task actions"]'), 'task page')
    await click(q('button[aria-label="Task actions"]')!)
    await waitFor(() => !!q('[data-menu-label="Focus on this task"]'), 'menu item')
    await click(q('[data-menu-label="Focus on this task"]')!)
    await waitFor(() => shownTask() === 'Write the report', 'focus screen')
    expect(location.pathname).toBe(`/focus/${id}`)
    await waitFor(() => q('[data-focus-next-subtask]')?.textContent === 'Collect the numbers', 'next subtask')
    expect(q('[data-focus-details]')?.dataset.focusDetails).toBe('closed')
    expect(q('[data-focus-notes]')).toBeNull()
    await click(q('[data-focus-details-toggle]')!)
    await waitFor(() => !!q('[data-focus-notes]')?.textContent?.includes('Outline first'), 'notes')
    expect(q('[data-focus-subtasks]')?.textContent).toContain('Collect the numbers')
    await waitFor(() => q('[data-focus-timer]')?.dataset.focusTimer === 'work', 'session running')
    expect(clock()).toBe('25:00')
    expect((await readFocus())?.taskId).toBe(id)
    await r.unmount()
  })

  it('From the focus list: g Shift+F shows A, and completing A moves on to B', async () => {
    const [a] = await focusList('A', 'B', 'C')
    const r = await shell({ view: 'inbox' })
    await key(document.body, 'g')
    await key(document.body, 'F', { shiftKey: true })
    await waitFor(() => shownTask() === 'A', 'first focus task')
    await key(document.body, 'Enter')
    await waitFor(() => shownTask() === 'B', 'next focus task')
    await waitFor(async () => !!(await db.tasks.get(a))?.completed_at, 'A completed')
    expect(q('[data-focus-done]')?.textContent).toContain('A')
    await r.unmount()
  })

  it('Focus done: completing C, the last open task of today\'s focus, says so and offers the picker', async () => {
    const [a, b, c] = await focusList('A', 'B', 'C')
    await mutate('task', a, { completed_at: T0 })
    await mutate('task', b, { completed_at: T0 })
    const r = await shell({ view: 'focus', id: c })
    await waitFor(() => shownTask() === 'C', 'C')
    await click(q('[data-focus-complete]')!)
    await waitFor(() => q('#focus-done-heading')?.textContent === 'Today’s focus is done.', 'focus done')
    expect(button('Choose a task')).toBeTruthy()
    // The heading shows when the session ends; the address follows once the completion is stored.
    await waitFor(() => location.pathname === '/focus', 'back to /focus')
    await r.unmount()
  })

  it('No focus chosen: the picker is offered, with the Daily check link in the Open Loops modes', async () => {
    await createTask({ title: 'Loose task' })
    const r = await shell()
    await waitFor(() => !!q('[data-empty-state="focus"]'), 'empty state')
    expect(q('[data-empty-state="focus"]')!.textContent).not.toContain('Daily check')
    await mutate('user_prefs', 'me', { method_mode: 'companion' })
    await waitFor(() => !!q('[data-empty-state="focus"]')!.textContent?.includes('Daily check'), 'method link')
    await click(button('Choose a task')!)
    await waitFor(() => !!q('[role="dialog"]')?.textContent?.includes('Loose task'), 'picker')
    await r.unmount()
  })

  it('No list keys on the Focus screen: c and j do nothing', async () => {
    const [a] = await focusList('A', 'B')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, 'c')
    await key(document.body, 'j')
    await flush()
    expect(shownTask()).toBe('A')
    expect((await db.tasks.get(a))!.completed_at).toBeNull()
    expect(await readFocus()).toBeNull()
    await r.unmount()
  })

  it('Unknown or closed task: says so and falls back to the focus list', async () => {
    await focusList('A')
    const r = await shell({ view: 'focus', id: 'nope' })
    await waitFor(() => shownTask() === 'A', 'fallback')
    expect(document.body.textContent).toContain('That task is not available any more')
    await r.unmount()
  })
})

describe('a running session', () => {
  it('Start and pause: Space twice two seconds apart runs two seconds, then Paused and Resume', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => q('[data-focus-timer]')?.dataset.focusTimer === 'work', 'running')
    await advance(2000)
    await key(document.body, ' ')
    await waitFor(() => q('[data-focus-phase]')?.textContent === 'Paused', 'paused')
    expect(q('[data-focus-toggle]')?.textContent).toBe('Resume')
    expect(clock()).toBe('24:58')
    await r.unmount()
  })

  it('Complete the task: Enter completes it, ends the session and shows the time worked', async () => {
    const [a] = await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await advance(12 * MIN)
    await key(document.body, 'Enter')
    await waitFor(() => !!q('[data-focus-done="complete"]'), 'done')
    expect(q('[data-focus-worked]')?.textContent).toBe('12:00 worked')
    await waitFor(async () => !!(await db.tasks.get(a))?.completed_at, 'completed')
    await r.unmount()
  })

  it('Leave and come back: Esc shows the previous view, and g Shift+F the same task five minutes further', async () => {
    await focusList('A', 'B')
    const r = await shell({ view: 'today' })
    navigate({ view: 'focus' })
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    // Esc has its visible button too: Back, in the header or the phone bar.
    expect(q('[data-page-back]')).toBeTruthy()
    await key(document.body, 'Escape')
    await waitFor(() => location.pathname === '/today', 'previous view')
    await advance(5 * MIN)
    await key(document.body, 'g')
    await key(document.body, 'F', { shiftKey: true })
    await waitFor(() => shownTask() === 'A' && !!q('[data-running]'), 'back')
    expect(clock()).toBe('20:00')
    await r.unmount()
  })

  it('Typing is not intercepted: Space in the subtask field types', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await click(q('[data-focus-details-toggle]')!)
    await waitFor(() => !!q('[data-add-subtask] textarea'), 'the subtask field')
    const input = q<HTMLTextAreaElement>('[data-add-subtask] textarea')!
    input.focus()
    await key(input, ' ')
    await flush()
    expect(q('[data-focus-timer]')?.dataset.focusTimer).toBe('idle')
    expect(await readFocus()).toBeNull()
    await r.unmount()
  })

  it('Task completed elsewhere: the session ends, the done state names it and the next task is offered', async () => {
    const [a] = await focusList('A', 'B')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await applyOps([{ id: 'r1', entity: 'task', entityId: a, field: 'completed_at', value: Date.now(), ts: Date.now() + 3_600_000, device: 'phone' } as Op])
    await waitFor(() => !!q('[data-focus-done="complete"]'), 'done')
    expect(q('[data-focus-done]')?.textContent).toContain('A')
    expect(shownTask()).toBe('B')
    expect(button('Start the next session')).toBeTruthy()
    await r.unmount()
  })

  it('Notes edited elsewhere: the notes change without a reload and the timer keeps running', async () => {
    const [a] = await focusList('A')
    await mutate('task', a, { description: 'Old notes' })
    setFocusDetailsOpen(true)
    const r = await shell()
    await waitFor(() => !!q('[data-focus-notes]')?.textContent?.includes('Old notes'))
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await applyOps([{ id: 'n1', entity: 'task', entityId: a, field: 'description', value: 'New notes', ts: Date.now() + 3_600_000, device: 'phone' } as Op])
    await waitFor(() => !!q('[data-focus-notes]')?.textContent?.includes('New notes'), 'notes')
    expect(q('[data-running]')).toBeTruthy()
    await r.unmount()
  })

  it('Menu: the three modes with the current one checked, Change task, Remove from focus (phone-touch-focus), the noise toggle, Today’s sessions, Settings and Help; modes disabled while running', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await click(q('button[aria-label="More actions"]')!)
    await waitFor(() => !!q('[data-menu-label="Pomodoro"]'))
    const labels = [...document.querySelectorAll('[role="menu"] [data-menu-label]')].map((x) => x.getAttribute('data-menu-label'))
    expect(labels).toEqual(['Pomodoro', 'Flowtime', 'Countdown', 'Change task', 'Remove from focus', 'Noise on', 'Today’s sessions', 'Settings', 'Help'])
    expect(q('[data-menu-label="Pomodoro"]')?.getAttribute('aria-checked')).toBe('true')
    await key(document.body, 'Escape')
    await click(q('[data-focus-toggle]')!)
    await waitFor(() => !!q('[data-running]'))
    await click(q('button[aria-label="More actions"]')!)
    await waitFor(() => !!q('[data-menu-label="Flowtime"]'))
    expect(q<HTMLButtonElement>('[data-menu-label="Flowtime"]')!.disabled).toBe(true)
    await r.unmount()
  })
})

describe('accessibility', () => {
  it('Announcements: the time left at 25, 20, 15, 10, 5 and 1 minute and the end, nothing between', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    const live = () => q('[data-focus-live]')!.textContent
    const said: string[] = []
    const note = () => { const s = live() ?? ''; if (s && s !== said[said.length - 1]) said.push(s) }
    await key(document.body, ' ')
    await waitFor(() => live() === '25 minutes left')
    note()
    expect(q('[data-focus-clock]')?.closest('[aria-hidden="true"]')).toBeTruthy()
    for (let m = 1; m <= 26; m++) {
      await advance(MIN)
      note()
    }
    expect(said).toEqual(['25 minutes left', '20 minutes left', '15 minutes left', '10 minutes left', '5 minutes left', '1 minute left', 'Session done'])
    await r.unmount()
  })

  it('Done state focus: the end moves focus to the done state\'s first action', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await advance(25 * MIN)
    await waitFor(() => !!q('[data-focus-done="work"]'), 'done')
    await waitFor(() => (document.activeElement as HTMLElement | null)?.dataset.doneAction === 'break', 'focus on Start the break')
    expect([...document.querySelectorAll('[data-done-action]')].map((b) => b.textContent)).toEqual(['Start the break', 'Complete the task', 'Next task'])
    expect(q('[data-focus-worked]')?.textContent).toBe('25:00 worked')
    await r.unmount()
  })
})

// The stage (OpenSpec change focus-redesign, tasks 1.1-1.4 and 2.1).
describe('the stage (focus-redesign)', () => {
  afterEach(() => setShortcutHints(false))
  const primary = () => [...document.querySelectorAll<HTMLButtonElement>('[data-focus] .ui-btn--primary')]

  it('One title: the header reads "Focus" alone, and the state line reads "Pomodoro · Work · 2 of 4"', async () => {
    const [a] = await focusList('A')
    await writeFocus(start(idleState(a, 'pomodoro', T0, { cycle: 2, lengthMinutes: 25 }), T0, FOCUS_DEFAULTS))
    const r = await shell()
    await waitFor(() => q('[data-focus-phase]')?.textContent === 'Pomodoro · Work · 2 of 4', 'state line')
    expect(q('[data-page-meta]')).toBeNull()
    expect(q('[data-page-header] [data-focus-toggle]')).toBeNull()
    expect(q('[data-focus-toggle]')?.textContent).toBe('Pause')
    expect(primary().map((b) => b.textContent)).toEqual(['Pause'])
    // No card around the timer and no printed key line by default (interface rule 5).
    expect(q('[data-focus-timer]')?.closest('.rounded-card')).toBeNull()
    expect(q('[data-focus-hints]')).toBeNull()
    await r.unmount()
  })

  it('A break is the same stage: the title dims, the timer reads "Break · 5 min" in minutes, "End the break" is the one primary button, and no dialog opens (focus-break-visible)', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await advance(25 * MIN)
    await waitFor(() => !!q('[data-focus-done="work"]') || q('[data-done-action="break"]') !== null, 'done')
    await click(q('[data-done-action="break"]')!)
    await waitFor(() => q('[data-focus-timer]')?.dataset.focusTimer === 'break', 'break')
    // Minutes, without seconds: no ticking digits and no second line saying the same.
    expect(q('[data-focus-break-left]')?.textContent).toBe('Break · 5 min')
    expect(q('[data-focus-break-left]')?.closest('[aria-hidden]')).toBeNull()
    expect(clock()).toBeUndefined()
    expect(q('[data-focus-phase]')).toBeNull()
    expect(shownTask()).toBe('A')
    expect(q('[data-focus-title]')?.hasAttribute('data-resting')).toBe(true)
    expect(q('[data-focus]')?.hasAttribute('data-resting')).toBe(true)
    expect(primary().map((b) => b.textContent)).toEqual(['End the break'])
    expect(q('[role="dialog"]')).toBeNull()
    // Rounded up: 4:30 left still reads 5 min, 3:30 left reads 4 min.
    await advance(30_000)
    expect(q('[data-focus-break-left]')?.textContent).toBe('Break · 5 min')
    await advance(MIN)
    await waitFor(() => q('[data-focus-break-left]')?.textContent === 'Break · 4 min', '4 min')
    await key(document.body, 'b')
    await waitFor(() => !q('[data-focus]')?.hasAttribute('data-resting'), 'the break ended')
    await r.unmount()
  })

  it('A paused break: the same minutes line, "Paused" under it, and Resume first (focus-break-visible)', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await key(document.body, 'b')
    await waitFor(() => q('[data-focus-break-left]')?.textContent === 'Break · 5 min', 'break')
    await key(document.body, ' ')
    await waitFor(() => q('[data-focus-phase]')?.textContent === 'Paused', 'paused')
    expect(q('[data-focus-break-left]')?.textContent).toBe('Break · 5 min')
    expect(primary().map((b) => b.textContent)).toEqual(['Resume'])
    await r.unmount()
  })

  it('End the break on the stage: the break\'s done state follows and no session starts on its own (focus-break-visible)', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await key(document.body, 'b')
    await waitFor(() => q('[data-focus-break-left]')?.textContent === 'Break · 5 min', 'break')
    await click(primary().find((b) => b.textContent === 'End the break')!)
    await waitFor(() => q('#focus-done-heading')?.textContent === 'Break over', 'break over')
    expect(q('[data-done-action="start"]')?.textContent).toBe('Start the next session')
    expect((await readFocus())?.phase).toBe('done')
    expect(q('[data-focus-break-left]')).toBeNull()
    await r.unmount()
  })

  it('Done state content: the session is done with 25:00 worked, "Start the break" is the one primary button, the other steps and +5 and +15 min are quiet', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await advance(25 * MIN)
    await waitFor(() => !!q('[data-focus-done]') || !!q('#focus-done-heading'), 'done')
    expect(q('#focus-done-heading')?.textContent).toBe('Session done')
    expect(q('[data-focus-worked]')?.textContent).toBe('25:00 worked')
    expect(primary().map((b) => b.textContent)).toEqual(['Start the break'])
    const quiet = [...document.querySelectorAll<HTMLButtonElement>('[data-focus-controls] .ui-btn--ghost')].map((b) => b.textContent)
    expect(quiet).toEqual(['Complete the task', 'Next task', '+5 min', '+15 min'])
    await r.unmount()
  })

  it('Tick the next subtask: it completes with Undo, the following open subtask takes its place, and the timer keeps running', async () => {
    const [a] = await focusList('A')
    const first = await createTask({ title: 'Collect the merged PRs', parent_id: a })
    await createTask({ title: 'Write the summary', parent_id: a })
    const r = await shell()
    await waitFor(() => q('[data-focus-next-subtask]')?.textContent === 'Collect the merged PRs', 'next subtask')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await click(q('[data-focus-next-subtask] button')!)
    await waitFor(async () => !!(await db.tasks.get(first))?.completed_at, 'completed')
    await waitFor(() => q('[data-focus-next-subtask]')?.textContent === 'Write the summary', 'the following subtask')
    // The Undo toast follows the write in its own step: wait for it, as for the states above.
    await waitFor(() => !!document.body.textContent?.includes('Undo'), 'Undo')
    expect(q('[data-running]')).toBeTruthy()
    await r.unmount()
  })

  it('Disclosure remembered: opened on one task, it is open on the next task on this device', async () => {
    const [, b] = await focusList('A', 'B')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    expect(q('[data-focus-details-toggle]')?.getAttribute('aria-expanded')).toBe('false')
    await click(q('[data-focus-details-toggle]')!)
    await waitFor(() => q('[data-focus-details]')?.dataset.focusDetails === 'open', 'open')
    navigate({ view: 'inbox' })
    await waitFor(() => !q('[data-focus]'), 'left')
    navigate({ view: 'focus', id: b })
    await waitFor(() => shownTask() === 'B', 'B')
    expect(q('[data-focus-details]')?.dataset.focusDetails).toBe('open')
    expect(q('[data-focus-details-toggle]')?.getAttribute('aria-expanded')).toBe('true')
    await r.unmount()
  })

  it('Keys in tooltips: Next task and Take a break are icon buttons with their keys; the key line prints only with "Show shortcut hints" on', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    expect(q('[data-focus-next]')?.getAttribute('aria-label')).toBe('Next task')
    expect(q('[data-focus-break]')?.getAttribute('aria-label')).toBe('Take a break')
    expect(q('[data-focus-break]')?.getAttribute('aria-keyshortcuts')).toBe('b')
    setShortcutHints(true)
    await waitFor(() => !!q('[data-focus-hints]'), 'hints')
    await r.unmount()
  })

  it('Today’s sessions: the menu entry opens the sheet, which lists the session just run', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await advance(10 * MIN)
    await click(q('button[aria-label="More actions"]')!)
    await waitFor(() => !!q('[data-menu-label="Today’s sessions"]'))
    await click(q('[data-menu-label="Today’s sessions"]')!)
    await waitFor(() => !!q('[data-focus-sessions-summary]'), 'the sheet')
    expect(q('[data-focus-sessions-summary]')?.textContent).toBe('1 session · 10m')
    expect(q('[data-focus-sessions]')?.textContent).toContain('A')
    await r.unmount()
  })
})

describe('the task\'s due (ux-feedback-2)', () => {
  afterEach(() => setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' }))

  it('follows the 12-hour format instead of showing 15:00', async () => {
    setDateTime({ date_format: 'day-month', time_format: '12h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
    const id = await createTask({ title: 'Call the bank', due: { date: TODAY, time: '15:00' } })
    setFocusDetailsOpen(true)
    const r = await render(<FocusDetails task={(await db.tasks.get(id))!} subtasks={[]} />)
    const text = r.container.querySelector('[data-focus-due]')?.textContent ?? ''
    expect(text).toMatch(/3:00\sPM/)
    expect(text).not.toContain('15:00')
    await r.unmount()
  })
})

// Ways in and timer comforts (OpenSpec change focus-everywhere, tasks 2.3, 3.1,
// 3.2 and 3.4).
describe('focus everywhere', () => {
  async function panel(id: string, readOnly = false) {
    const { TaskDetail } = await import('../task-detail/TaskDetail')
    return render(<TaskDetail taskId={id} userId="u1" projects={[]} labelMap={new Map()} onClose={() => {}} readOnly={readOnly} />)
  }

  it('Start from the panel header: Pomodoro, nothing running, the Focus button opens /focus/<id> with a 25 minute session running', async () => {
    const id = await createTask({ title: 'Write the report' })
    const r = await panel(id)
    await waitFor(() => !!q('[data-panel-focus]'), 'the Focus button')
    expect(q('[data-panel-focus]')?.getAttribute('aria-label')).toBe('Start focus')
    await click(q('[data-panel-focus]')!)
    await waitFor(() => location.pathname === `/focus/${id}`, 'navigated')
    await waitFor(async () => (await readFocus())?.phase === 'work', 'running')
    expect((await readFocus())).toMatchObject({ taskId: id, plannedMs: 25 * MIN })
    await r.unmount()
  })

  it('Already running here: the button opens the same session, the timer unchanged', async () => {
    const id = await createTask({ title: 'Write the report' })
    const r = await panel(id)
    await waitFor(() => !!q('[data-panel-focus]'))
    await click(q('[data-panel-focus]')!)
    await waitFor(async () => {
      const session = await readFocus()
      return session?.phase === 'work' && !!session.entryId
    }, 'initial focus entry created')
    const before = await readFocus()
    vi.setSystemTime(T0 + 3 * MIN)
    await click(q('[data-panel-focus]')!)
    await flush()
    expect(await readFocus()).toEqual(before)
    await r.unmount()
  })

  it('Viewer and completed tasks: no Focus button and no "Focus on this task"', async () => {
    const done = await createTask({ title: 'Done already' })
    await mutate('task', done, { completed_at: T0 })
    const r = await panel(done)
    await waitFor(() => !!q('button[aria-label="Task actions"]'), 'header')
    expect(q('[data-panel-focus]')).toBeNull()
    await click(q('button[aria-label="Task actions"]')!)
    await waitFor(() => !!q('[role="menu"]'))
    expect(q('[data-menu-label="Focus on this task"]')).toBeNull()
    await r.unmount()
    const other = await createTask({ title: 'Theirs' })
    const r2 = await panel(other, true)
    await waitFor(() => !!q('button[aria-label="Task actions"]'), 'header')
    expect(q('[data-panel-focus]')).toBeNull()
    await r2.unmount()
  })

  it('Countdown asks first: Start focus opens the screen with the length dialog and its preset chips; the "40" chip starts at once', async () => {
    await mutate('user_prefs', 'me', { focus_mode: 'countdown' })
    const id = await createTask({ title: 'Write the report' })
    const r = await shell({ view: 'inbox' })
    const { startFocusOn } = await import('./startFocus')
    await startFocusOn(id)
    await waitFor(() => !!q('[data-focus-length]'), 'length dialog')
    expect(await readFocus()).toBeNull()
    expect([...document.querySelectorAll('[data-focus-preset]')].map((b) => b.textContent)).toEqual(['10 min', '20 min', '40 min'])
    await click(q('[data-focus-preset="40"]')!)
    await waitFor(() => !q('[data-focus-length]'), 'dialog closed')
    await waitFor(async () => (await readFocus())?.phase === 'work', 'running')
    expect(await readFocus()).toMatchObject({ taskId: id, plannedMs: 40 * MIN })
    await r.unmount()
  })

  it('One-tap preset: in Countdown, Space on the Focus screen then a chip of the synced presets starts that length', async () => {
    await mutate('user_prefs', 'me', { focus_mode: 'countdown', focus_presets: '15,45,90' })
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-focus-length]'), 'length dialog')
    expect([...document.querySelectorAll('[data-focus-preset]')].map((b) => b.textContent)).toEqual(['15 min', '45 min', '90 min'])
    await click(q('[data-focus-preset="45"]')!)
    await waitFor(() => clock() === '45:00', 'running 45')
    await r.unmount()
  })

  it('Five more minutes: the done state offers +5 and +15 min; +5 runs 5:00 on the same task', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await advance(25 * MIN)
    await waitFor(() => !!q('[data-focus-done="work"]'), 'done')
    expect([...document.querySelectorAll('[data-focus-extend]')].map((b) => b.textContent)).toEqual(['+5 min', '+15 min'])
    await advance(MIN)
    await click(q('[data-focus-extend="5"]')!)
    await waitFor(() => clock() === '5:00' && !!q('[data-running]'), 'five more minutes')
    expect(shownTask()).toBe('A')
    await r.unmount()
  })

  it('Gone after ten minutes: the done state keeps its usual actions only', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await key(document.body, ' ')
    await waitFor(() => !!q('[data-running]'))
    await advance(25 * MIN)
    await waitFor(() => !!q('[data-focus-extend]'), 'offered')
    await advance(11 * MIN)
    await waitFor(() => !q('[data-focus-extend]'), 'gone')
    expect(q('[data-focus-done="work"]')).toBeTruthy()
    await r.unmount()
  })

  it('Noise toggle: "Noise on" chooses Brown, then the menu offers "Noise off"', async () => {
    await focusList('A')
    const r = await shell()
    await waitFor(() => shownTask() === 'A')
    await click(q('button[aria-label="More actions"]')!)
    await waitFor(() => !!q('[data-menu-label="Noise on"]'))
    await click(q('[data-menu-label="Noise on"]')!)
    await waitFor(async () => (await db.userPrefs.get('me'))?.focus_noise === 'brown', 'stored')
    await click(q('button[aria-label="More actions"]')!)
    await waitFor(() => !!q('[data-menu-label="Noise off"]'), 'Noise off offered')
    await r.unmount()
  })
})

