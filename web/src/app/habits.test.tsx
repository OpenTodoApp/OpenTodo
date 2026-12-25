// @vitest-environment happy-dom
// Habits on screen (OpenSpec change habits, tasks 3.3, 4.1, 4.2): the month
// history grid (labels, keyboard, axe), the habit switch in the repeat field, the
// streak chip on rows and the Completed view without skipped records.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { occurrenceId } from '../lib/ids'
import { completeTask, createProject, createTask, resetDeviceId, updateTask } from '../lib/ops'
import { skipOccurrence } from '../lib/undoActions'
import { setHabitsOn } from '../lib/habitPrefs'
import type { Task } from '../lib/types'
import { click, key, render, spokenText, visibleText, waitFor } from '../ui/test-utils'
import { HabitHistory } from './HabitHistory'
import { RecurrenceField } from './RecurrenceField'
import { TaskListView } from './TaskListView'
import { TaskRow } from './TaskRow'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})


function task(over: Partial<Task>): Task {
  return {
    id: 'x', title: 'Habit', description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0,
    created_at: 1, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null,
    assignee_id: null, section_id: null, ical_extra: null, _clock: {}, ...over,
  }
}

/** The spec's October: every weekday, done up to the 13th except the 6th, skipped. */
function october(): { series: Task; records: Task[] } {
  const series = task({ id: 's1', recurrence: 'every weekday', due: { date: '2026-10-14' }, habit: true })
  const done = ['01', '02', '05', '07', '08', '09', '12', '13']
  const records = [...done, '06'].map((d) => task({
    id: occurrenceId('s1', `2026-10-${d}`), series_id: 's1', due: { date: `2026-10-${d}` }, completed_at: 1, skipped: d === '06',
  }))
  return { series, records }
}

const cell = (root: ParentNode, d: string) => root.querySelector<HTMLElement>(`[data-date="${d}"]`)!
const heading = (root: ParentNode) => root.querySelector('[data-habit-history] p')!.textContent

describe('HabitHistory', () => {
  // Day names follow the date format (here day-month, as the other habit tests use).
  const dateFormat = (date_format: 'system' | 'day-month') => setDateTime({ date_format, time_format: 'system', week_start: 'system' })
  afterEach(() => dateFormat('system'))

  it('marks October at a glance and labels each day with its state', async () => {
    dateFormat('day-month')
    const { series, records } = october()
    const r = await render(<HabitHistory series={series} records={records} today="2026-10-14" />)
    expect(heading(r.container)).toBe('October 2026')
    const states = (ds: string[]) => ds.map((d) => cell(r.container, `2026-10-${d}`).dataset.state)
    expect(states(['01', '02', '05', '07', '08', '09', '12', '13'])).toEqual(Array(8).fill('done'))
    expect(states(['06', '03', '04', '14', '15', '31'])).toEqual(['skipped', 'blank', 'blank', 'pending', 'upcoming', 'blank'])
    expect(cell(r.container, '2026-10-06').getAttribute('aria-label')).toBe('6 October, skipped')
    expect(cell(r.container, '2026-10-14').getAttribute('aria-current')).toBe('date')
    // Every state differs by more than colour: a glyph or a border.
    expect(cell(r.container, '2026-10-01').querySelector('[data-icon="check"]')).toBeTruthy()
    expect(cell(r.container, '2026-10-06').querySelector('[data-icon="minus"]')).toBeTruthy()
    expect(cell(r.container, '2026-10-14').querySelector('[data-icon="circle"]')).toBeTruthy()

    const axe = (await import('axe-core')).default
    const res = await axe.run(r.container, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations.map((v) => v.id)).toEqual([])
    await r.unmount()
  })

  it('moves with the arrow keys and changes month with Page Up, Page Down and the buttons', async () => {
    const { series, records } = october()
    const r = await render(<HabitHistory series={series} records={records} today="2026-10-14" />)
    const focused = () => r.container.querySelector<HTMLElement>('[tabindex="0"]')!.dataset.date
    expect(focused()).toBe('2026-10-14')
    await key(cell(r.container, '2026-10-14'), 'ArrowRight')
    expect(focused()).toBe('2026-10-15')
    expect(document.activeElement).toBe(cell(r.container, '2026-10-15'))
    await key(cell(r.container, '2026-10-15'), 'ArrowUp')
    expect(focused()).toBe('2026-10-08')
    await key(cell(r.container, '2026-10-08'), 'End')
    expect(focused()).toBe('2026-10-31')
    await key(cell(r.container, '2026-10-31'), 'PageUp')
    expect(heading(r.container)).toBe('September 2026')
    expect(focused()).toBe('2026-09-30')
    // September renders from local rows: before the first record, every day is blank.
    expect(cell(r.container, '2026-09-30').dataset.state).toBe('blank')
    await key(cell(r.container, '2026-09-30'), 'PageDown')
    expect(heading(r.container)).toBe('October 2026')
    await key(cell(r.container, '2026-10-30'), 'Home')
    expect(focused()).toBe('2026-10-01')
    await key(cell(r.container, '2026-10-01'), 'ArrowLeft')
    expect(heading(r.container)).toBe('September 2026')
    await click(r.container.querySelector('[aria-label="Next month"]')!)
    expect(heading(r.container)).toBe('October 2026')
    await click(r.container.querySelector('[aria-label="Previous month"]')!)
    expect(heading(r.container)).toBe('September 2026')
    await r.unmount()
  })
})

describe('RecurrenceField habit switch', () => {
  it('toggling writes one habit op, and the streak and grid render offline from local rows', async () => {
    const id = await createTask({ title: 'Stretch', due: { date: '2026-10-12' }, recurrence: 'every day' })
    await completeTask(id, { today: '2026-10-12' })
    await completeTask(id, { today: '2026-10-13' })
    const before = await db.outbox.count()
    const r = await render(<RecurrenceField task={(await db.tasks.get(id))!} />)
    await waitFor(() => !!r.container.querySelector('[role="switch"]'), 'the switch')
    const sw = r.container.querySelector<HTMLElement>('[role="switch"]')!
    expect(sw.closest('label')!.textContent).toContain('Track as a habit')
    expect(sw.getAttribute('aria-checked')).toBe('false')
    await click(sw)
    await waitFor(async () => (await db.outbox.count()) > before, 'the habit op')
    const ops = (await db.outbox.toArray()).slice(before)
    // Not decided yet: the switch also turns Habits on, in the same batch (habits-home D1).
    expect(ops.map((o) => [o.field, o.value])).toEqual([['habit', true], ['habits', 'on']])
    await waitFor(() => !!r.container.querySelector('[data-habits-turned-on]'), 'the one-time message')
    await r.unmount()

    const r2 = await render(<RecurrenceField task={(await db.tasks.get(id))!} />)
    await waitFor(() => !!r2.container.querySelector('[data-habit-streak]')?.textContent?.includes('Streak 2 · Best 2'))
    expect(r2.container.querySelector('[data-habit-streak]')!.textContent).toBe('Strength 10 · 2 of last 2 · Streak 2 · Best 2')
    expect(cell(r2.container, '2026-10-12').dataset.state).toBe('done')
    expect(cell(r2.container, '2026-10-14').dataset.state).toBe('pending')
    expect(fetch).not.toHaveBeenCalled()
    await r2.unmount()
  })

  it('is not offered for a completion-relative rule or a task without a rule', async () => {
    const rel = await createTask({ title: 'Water', due: { date: '2026-10-14' }, recurrence: 'every 3 days after completion' })
    await updateTask(rel, { habit: true })
    const r = await render(<RecurrenceField task={(await db.tasks.get(rel))!} />)
    expect(r.container.querySelector('[role="switch"]')).toBeNull()
    expect(r.container.querySelector('[data-habit-history]')).toBeNull()
    await r.unmount()
    const plain = await createTask({ title: 'Once' })
    const r2 = await render(<RecurrenceField task={(await db.tasks.get(plain))!} />)
    expect(r2.container.querySelector('[role="switch"]')).toBeNull()
    await r2.unmount()
  })
})

// phone-control-facts: a tap on Skip or This occurrence only acts and opens no tooltip.
describe('RecurrenceField actions on a touch screen', () => {
  it('says what Skip and This occurrence only do in lines under them, hidden with a fine pointer', async () => {
    const id = await createTask({ title: 'Stretch', due: { date: '2026-10-12' }, recurrence: 'every day' })
    const r = await render(<RecurrenceField task={(await db.tasks.get(id))!} />)
    const help = r.container.querySelector('[data-recurrence-actions-help]')!
    expect(help.className).toContain('pointer-fine:hidden')
    expect([...help.children].map((c) => c.textContent)).toEqual([
      '⤼ Skip · Move to the next occurrence without completing',
      'This occurrence only · Edit this occurrence alone and move the series on',
    ])
    await r.unmount()
    const plain = await createTask({ title: 'Once' })
    const r2 = await render(<RecurrenceField task={(await db.tasks.get(plain))!} />)
    expect(r2.container.querySelector('[data-recurrence-actions-help]')).toBeNull()
    await r2.unmount()
  })
})

describe('rows and views', () => {
  it('the streak chip has an accessible name, with "at risk" when the day has passed', async () => {
    const t = task({ id: 'h', title: 'Read', recurrence: 'every day', due: { date: '2026-10-14' }, habit: true })
    const r = await render(<ul><TaskRow task={t} selected={false} showProject={false} habit={{ current: 12, best: 30, pending: true, overdue: false, kept: 0, keptOf: 0, strength: 0, atRisk: false, backOnTrack: false }} onToggle={() => {}} onOpen={() => {}} /></ul>)
    const chip = r.container.querySelector<HTMLElement>('[data-streak]')!
    expect(spokenText(chip)).toBe('12-day streak')
    expect(visibleText(chip)).toBe('12')
    expect(chip.querySelector('[data-icon="flame"]')).toBeTruthy()
    expect(r.container.querySelector('[data-recurring]')).toBeTruthy()
    await r.unmount()
    const r2 = await render(<ul><TaskRow task={t} selected={false} showProject={false} habit={{ current: 3, best: 3, pending: true, overdue: true, kept: 0, keptOf: 0, strength: 0, atRisk: false, backOnTrack: false }} onToggle={() => {}} onOpen={() => {}} /></ul>)
    expect(spokenText(r2.container.querySelector('[data-streak]')!)).toBe('3-day streak, at risk')
    await r2.unmount()
  })

  it('a project shows a habit with its streak chip, and none while Habits is off', async () => {
    const p = await createProject({ name: 'Health' })
    const id = await createTask({ title: 'Meditate', due: { date: '2026-10-11' }, recurrence: 'every day', project_id: p })
    await updateTask(id, { habit: true })
    for (const d of ['2026-10-11', '2026-10-12', '2026-10-13']) await completeTask(id, { today: d })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => !!r.container.querySelector('[data-streak]'))
    expect(spokenText(r.container.querySelector('[data-streak]')!)).toBe('3-day streak')
    await setHabitsOn(false)
    await waitFor(() => !r.container.querySelector('[data-streak]'), 'no chip while off')
    expect(r.container.querySelector(`[data-task-id="${id}"]`)).toBeTruthy()
    await r.unmount()
  })

  it('Today lists a habit in its strip and not among its rows while Habits is on (habits-home "No habit shown twice")', async () => {
    const id = await createTask({ title: 'Meditate', due: { date: '2026-10-14' }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    const plain = await createTask({ title: 'Call Ana', due: { date: '2026-10-14' } })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => !!r.container.querySelector(`[data-strip-chip="${id}"]`), 'the strip')
    expect(r.container.querySelector(`[data-task-id="${id}"]`)).toBeNull()
    expect(r.container.querySelector(`[data-task-id="${plain}"]`)).toBeTruthy()
    // Off brings the row back and the strip goes.
    await setHabitsOn(false)
    await waitFor(() => !!r.container.querySelector(`[data-task-id="${id}"]`), 'the row while off')
    expect(r.container.querySelector('[data-today-habits]')).toBeNull()
    await r.unmount()
  })

  it('Today moves the strip after the list, above Close the day, once every habit is kept (habits-kept-below, #3422)', async () => {
    const id = await createTask({ title: 'Meditate', due: { date: '2026-10-14' }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    const plain = await createTask({ title: 'Call Ana', due: { date: '2026-10-14' } })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const after = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING)
    await waitFor(() => !!r.container.querySelector(`[data-strip-chip="${id}"]`) && !!r.container.querySelector(`[data-task-id="${plain}"]`), 'the strip')
    const strip = () => r.container.querySelector('[data-today-habits]')!
    expect(after(r.container.querySelector(`[data-task-id="${plain}"]`)!, strip())).toBe(true)
    await click(r.container.querySelector<HTMLElement>('[data-strip-check]')!)
    await waitFor(() => !!r.container.querySelector('[data-kept-card]'), 'the habit kept')
    expect(r.container.querySelectorAll('[data-today-habits]')).toHaveLength(1)
    expect(after(strip(), r.container.querySelector(`[data-task-id="${plain}"]`)!)).toBe(true)
    expect(after(r.container.querySelector('[data-close-day]')!, strip())).toBe(true)
    await r.unmount()
  })

  it('Completed lists a done record and not a skipped one', async () => {
    const id = await createTask({ title: 'Journal', due: { date: '2026-10-13' }, recurrence: 'every day' })
    await updateTask(id, { habit: true })
    await skipOccurrence(id, { today: '2026-10-13' })
    await completeTask(id, { today: '2026-10-14' })
    const r = await render(<TaskListView route={{ view: 'completed' }} />)
    await waitFor(() => r.container.querySelectorAll('[data-task-id]').length > 0)
    const ids = [...r.container.querySelectorAll<HTMLElement>('[data-task-id]')].map((e) => e.dataset.taskId)
    expect(ids).toEqual([occurrenceId(id, '2026-10-14')])
    await r.unmount()
  })
})
