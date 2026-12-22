// @vitest-environment happy-dom
// One row anatomy (OpenSpec changes ux-overhaul and rows-v2, task-list-presentation): every
// list reserves the same leading slot, so checkboxes align across flat and tree
// views, and the metadata line exists only when there is metadata.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import type { Label, Project, Task } from '../lib/types'
import { render, mockFetch, noPublicLinks, spokenText, visibleText, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'
import { TaskRow, type TaskRowProps } from './TaskRow'
import css from '../index.css?raw'

// The project header asks the server for its public links.
beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => { vi.unstubAllGlobals() })

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})


const task = (over: Partial<Task>): Task => ({
  id: 't', title: 'Task', description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0,
  created_at: 0, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null, assignee_id: null, _clock: {}, ...over,
} as Task)

/** The children of a row before its checkbox: the leading slot, and the tick box when the list offers one. */
function anatomy(li: Element): string[] {
  const out: string[] = []
  for (const child of li.children) {
    if (child.querySelector('button[aria-label^="Complete "], button[aria-label^="Reopen "]') || child.matches('button[aria-label^="Complete "]')) break
    if (child.hasAttribute('data-drop-indicator')) continue
    out.push(child.hasAttribute('data-leading-slot') ? 'slot' : child.tagName.toLowerCase())
  }
  return out
}

describe('leading slot', () => {
  it('is reserved in flat and tree views alike, with the chevron only on rows with children', async () => {
    const project = await createProject({ name: 'Home' })
    const parent = await createTask({ title: 'Plan trip', project_id: project, due: { date: '2026-10-14' } })
    await createTask({ title: 'Book flights', project_id: project, parent_id: parent })
    await createTask({ title: 'Call mum', due: { date: '2026-10-14' } })
    const { setDateTime } = await import('../lib/dates')
    setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
    const { vi } = await import('vitest')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
    try {
      const today = await render(<TaskListView route={{ view: 'today' }} />)
      await waitFor(() => today.container.textContent!.includes('Call mum'))
      const flat = [...today.container.querySelectorAll('[data-task-id]')]
      expect(flat.length).toBeGreaterThan(0)
      for (const li of flat) expect(anatomy(li)[0]).toBe('slot')
      expect(today.container.querySelector('[data-leading-slot] button')).toBeNull()
      await today.unmount()

      const list = await render(<TaskListView route={{ view: 'project', id: project }} />)
      await waitFor(() => list.container.textContent!.includes('Book flights'))
      const rows = [...list.container.querySelectorAll('[data-task-id]')]
      for (const li of rows) expect(anatomy(li)[0]).toBe('slot')
      const parentRow = rows.find((r) => r.getAttribute('data-task-id') === parent)!
      expect(parentRow.querySelector('[data-leading-slot] button[aria-expanded]')).toBeTruthy()
      const childRow = rows.find((r) => r.textContent?.includes('Book flights'))!
      expect(childRow.querySelector('[data-leading-slot] button')).toBeNull()
      await list.unmount()
    } finally {
      vi.useRealTimers()
      setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
    }
  })
})

describe('metadata line', () => {
  it('is absent on a bare task and present once there is something to show', async () => {
    const bare = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} /></ul>)
    expect(bare.container.querySelector('[data-row-meta]')).toBeNull()
    await bare.unmount()
    const dated = await render(<ul><TaskRow task={task({ estimate_minutes: 30 })} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} /></ul>)
    expect(dated.container.querySelector('[data-row-meta]')).toBeTruthy()
    await dated.unmount()
  })
})

// One row language (OpenSpec change rows-v2, task-list-presentation "Metadata
// language", "Time column", "One row anatomy"; design D1 to D6).
describe('one row language (rows-v2)', () => {
  const row = (over: Partial<Task>, extra: Partial<TaskRowProps> = {}) =>
    render(<ul><TaskRow task={task(over)} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} {...extra} /></ul>)
  const L = (id: string, name: string) => ({ id, name, color: '#0f0' }) as unknown as Label
  const atNoon = async <T,>(fn: () => Promise<T>) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
    try { return await fn() } finally { vi.useRealTimers() }
  }

  it('a recurring evening task under This Evening shows no date text and the repeat mark beside the title, read as "repeats"', () => atNoon(async () => {
    const r = await row({ due: { date: '2026-10-14' }, evening: true, recurrence: 'every day' }, { implied: { date: '2026-10-14', evening: true } })
    expect(r.container.querySelector('[data-date]')).toBeNull()
    const repeat = r.container.querySelector('[data-row-head] [data-repeat]')!
    expect(visibleText(repeat)).toBe('')
    expect(spokenText(repeat)).toBe('repeats')
    expect(repeat.className).toContain('text-faint')
    expect(repeat.querySelector('svg')).toBeTruthy()
    // Nothing else to show: the row is one line.
    expect(r.container.querySelector('[data-row-meta]')).toBeNull()
    await r.unmount()
  }))

  it('a timed task due today: "10:00" in the accent colour under Today, "Today 10:00" elsewhere', () => atNoon(async () => {
    const inToday = await row({ due: { date: '2026-10-14', time: '10:00' } }, { implied: { date: '2026-10-14' } })
    const d = inToday.container.querySelector('[data-date]')!
    expect(visibleText(d)).toBe('10:00')
    expect(d.className).toContain('text-accent')
    await inToday.unmount()
    const elsewhere = await row({ due: { date: '2026-10-14', time: '10:00' } })
    expect(visibleText(elsewhere.container.querySelector('[data-date]')!)).toBe('Today 10:00')
    expect(elsewhere.container.querySelector('[data-date]')!.className).toContain('text-accent')
    await elsewhere.unmount()
  }))

  // The due ladder (page-rhythm D7, task-list-presentation "Due ladder in Calm rows").
  const dateOf = async (over: Partial<Task>, extra: Partial<TaskRowProps> = {}) => {
    const r = await row(over, extra)
    const d = r.container.querySelector('[data-date]')
    const out = d ? { text: visibleText(d), cls: d.className } : null
    await r.unmount()
    return out
  }

  it('the due ladder: later muted, tomorrow default, today accent (timed or not), earlier danger', () => atNoon(async () => {
    expect((await dateOf({ due: { date: '2026-10-18' } }))!.cls).toContain('text-muted')
    const tomorrow = (await dateOf({ due: { date: '2026-10-15' } }))!
    expect(tomorrow.text).toBe('Tomorrow')
    expect(tomorrow.cls).toContain('text-default')
    const today = (await dateOf({ due: { date: '2026-10-14' } }))!
    expect(today.text).toBe('Today')
    expect(today.cls).toContain('text-accent')
    expect((await dateOf({ due: { date: '2026-10-11' } }, { implied: { date: '2026-10-14' } }))!.cls).toContain('text-danger')
    // A heading for the day leaves the date text out, under Today and under Tomorrow.
    expect(await dateOf({ due: { date: '2026-10-14' } }, { implied: { date: '2026-10-14' } })).toBeNull()
    expect(await dateOf({ due: { date: '2026-10-15' } }, { implied: { date: '2026-10-15' } })).toBeNull()
  }))

  it('the deadline keeps its countdown tone beside a ladder date', () => atNoon(async () => {
    const r = await row({ due: { date: '2026-10-15' }, deadline: '2026-10-16' })
    expect(r.container.querySelector('[data-date]')!.className).toContain('text-default')
    const deadline = r.container.querySelector('[data-deadline]')!
    expect(visibleText(deadline)).toBe('2d')
    expect(deadline.className).toContain('text-warning')
    await r.unmount()
  }))

  it('midnight moves a task up the ladder: tomorrow, then today, then earlier', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
      expect((await dateOf({ due: { date: '2026-10-15' } }))!.cls).toContain('text-default')
      vi.setSystemTime(new Date(2026, 9, 15, 12, 0))
      const today = (await dateOf({ due: { date: '2026-10-15' } }))!
      expect([today.text, today.cls.includes('text-accent')]).toEqual(['Today', true])
      vi.setSystemTime(new Date(2026, 9, 16, 12, 0))
      expect((await dateOf({ due: { date: '2026-10-15' } }))!.cls).toContain('text-danger')
    } finally { vi.useRealTimers() }
  })

  it('uses the priority outline for P1 to P3 and keeps P4 neutral', async () => {
    const ring = async (priority: Task['priority']) => {
      const r = await row({ priority })
      const cls = r.container.querySelector('[data-check-mark]')!.className
      await r.unmount()
      return cls
    }
    expect(await ring(1)).toContain('border-p1')
    expect(await ring(2)).toContain('border-p2')
    expect(await ring(3)).toContain('border-p3')
    expect(await ring(4)).toContain('border-input')
    expect(await ring(4)).not.toContain('border-p4')
  })

  it('One run of text: no item of the line has a pill background; the dots are generated content, not text', () => atNoon(async () => {
    const fields = await row({ due: { date: '2026-10-16', time: '14:00' }, estimate_minutes: 45, recurrence: 'every week', start: '2026-10-01' }, { blockedBy: 2, breadcrumb: 'Parent', timeColumn: true, implied: { date: '2026-10-16' } })
    const meta = fields.container.querySelector('[data-row-meta]')!
    const items = meta.querySelectorAll('[data-row-item]')
    expect(items.length).toBeGreaterThan(2)
    for (const item of items) expect(item.className).not.toMatch(/\bbg-|rounded-chip/)
    // No separator text node: a screen reader hears the items without the dots.
    expect(meta.textContent).not.toContain('·')
    expect(visibleText(fields.container.querySelector('[data-estimate]')!)).toBe('45m')
    expect(spokenText(fields.container.querySelector('[data-estimate]')!)).toBe('Estimate 45m')
    expect(fields.container.querySelector('[data-row-time]')!.textContent).toBe('14:00')
    expect(fields.container.querySelector('[data-date]')).toBeNull()
    await fields.unmount()
  }))

  it('Three labels on a row: two chips and "+1", read in full; the open label is left out', async () => {
    const labels = [L('l1', 'errand'), L('l2', 'call'), L('l3', 'home')]
    const r = await row({ labels: ['l1', 'l2', 'l3'] }, { labels })
    await waitFor(() => !!r.container.querySelector('[data-label-chips][aria-label]'), 'the One line labels')
    const group = r.container.querySelector('[data-row-meta] [data-label-chips]')!
    expect([...group.querySelectorAll(':not([aria-hidden]) > [data-label-chip]')].map((c) => c.textContent)).toEqual(['errand', 'call'])
    expect(visibleText(group.querySelector('[data-label-more]')!)).toBe('+1')
    expect(group.getAttribute('aria-label')).toBe('Labels: errand, call, home')
    await r.unmount()
    const inView = await row({ labels: ['l1', 'l2', 'l3'] }, { labels, omitLabel: 'l1' })
    expect([...inView.container.querySelectorAll('[data-label-chip]')].map((c) => c.textContent)).toEqual(['call', 'home'])
    expect(inView.container.querySelector('[data-label-more]')).toBeNull()
    await inView.unmount()
  })

  it('fits the fixed label column, showing full names for a cut chip and the overflow count', async () => {
    const long = 'A label too long for the slot'
    const labels = [L('l1', long), L('l2', 'call'), L('l3', 'home')]
    let width = 110
    let resize: () => void = () => {}
    const computedStyle = window.getComputedStyle.bind(window)
    const mockStyle = vi.spyOn(window, 'getComputedStyle').mockImplementation((el) =>
      el.matches('[data-row-cell="labels"]')
        ? ({ gridColumnStart: 'labels' } as CSSStyleDeclaration)
        : computedStyle(el))
    const mockClientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.matches('[data-row-cell="labels"]') ? width : 0
    })
    const mockWidth = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.matches('[data-label-chip]')) return this.textContent === long ? 140 : 32
      return this.textContent === '+' || this.textContent === '0' ? 8 : 0
    })
    vi.stubGlobal('ResizeObserver', class {
      private targets = new Set<Element>()
      constructor(callback: (entries: { target: Element }[]) => void) {
        resize = () => callback([...this.targets].map((target) => ({ target })))
      }
      observe(target: Element) { this.targets.add(target) }
      unobserve(target: Element) { this.targets.delete(target) }
      disconnect() { this.targets.clear() }
    })
    try {
      const r = await row({ labels: labels.map((label) => label.id) }, { labels, layout: 'line' })
      const group = r.container.querySelector('[data-row-cell="labels"] [data-label-chips]')!
      const shown = () => [...group.querySelectorAll('[data-label-chip]')]
        .filter((chip) => !chip.closest('[aria-hidden="true"]')).map((chip) => chip.textContent)
      const overflow = () => group.querySelector('[data-label-more]')
      await waitFor(() => overflow()?.textContent?.startsWith('+2') === true, 'fit measured')
      expect(shown()).toEqual([long])
      expect(group.querySelector('[data-tip][tabindex="0"]')?.getAttribute('data-tip')).toBe(long)
      expect(visibleText(overflow()!)).toBe('+2')
      expect(overflow()!.getAttribute('data-tip')).toBe('call, home')
      expect(overflow()!.getAttribute('tabindex')).toBe('0')
      expect(spokenText(group)).toContain(long)
      expect(spokenText(group)).toContain('call, home')
      width = 220
      await act(async () => resize())
      expect(shown()).toEqual([long, 'call', 'home'])
      expect(group.querySelector('[data-tip]')).toBeNull()
      expect(overflow()).toBeNull()
      await r.unmount()
    } finally {
      mockWidth.mockRestore()
      mockClientWidth.mockRestore()
      mockStyle.mockRestore()
    }
  })

  it('counts sit beside the title, quiet and read in full; a row with only counts is one line', async () => {
    const r = await row({ description: 'n' }, { progress: { done: 2, total: 3 }, labels: [L('l1', 'errand')] })
    const li = r.container.querySelector('li')!
    // The counts close the marks' run, right after the title (sidebar-brand-and-row-grid D3).
    const counts = li.querySelector('[data-row-head] > [data-row-marks] > [data-row-counts]')!
    expect(counts.parentElement!.previousElementSibling!.hasAttribute('data-row-title')).toBe(true)
    for (const cls of ['text-faint', 'group-hover:text-muted', 'group-focus-within:text-muted', 'tabular-nums']) expect(counts.className).toContain(cls)
    expect(counts.querySelector('button, [tabindex]')).toBeNull()
    expect(visibleText(counts.querySelector('[data-progress]')!)).toBe('2/3')
    expect(spokenText(counts.querySelector('[data-progress]')!)).toBe('2 of 3 subtasks completed')
    // A 12 px ring before the count, in the counts' own colour, decorative (task-progress D2).
    const ring = counts.querySelector('[data-progress] svg[data-progress-ring]')!
    expect(ring.getAttribute('width')).toBe('12')
    expect(ring.getAttribute('aria-hidden')).toBe('true')
    expect(ring.getAttribute('class')).not.toContain('text-accent')
    expect(ring.querySelectorAll('circle')).toHaveLength(2)
    expect(spokenText(counts.querySelector('[data-notes]')!)).toBe('Has notes')
    await r.unmount()
    const only = await row({ description: 'n' }, { progress: undefined })
    expect(only.container.querySelector('[data-row-head] [data-notes]')).toBeTruthy()
    expect(only.container.querySelector('[data-row-meta]')).toBeNull()
    await only.unmount()
  })

  it('Each slot holds one kind of fact: the labels in their slot, the deadline in the facts, the progress beside the title (sidebar-brand-and-row-grid D2)', () => atNoon(async () => {
    const place = async (patch: Partial<Task>, extraProps: Record<string, unknown>) => {
      const r = await row(patch, extraProps)
      const out = {
        labels: !!r.container.querySelector('[data-row-cell="labels"] [data-label-chips]'),
        progressInHead: !!r.container.querySelector('[data-row-head] [data-row-marks] [data-progress]'),
        deadlineInRest: !!r.container.querySelector('[data-row-rest] [data-deadline]'),
        extra: !!r.container.querySelector('[data-row-cell="extra"]'),
      }
      await r.unmount()
      return out
    }
    const progress = { done: 1, total: 2 }
    expect(await place({ labels: ['l1'], deadline: '2026-10-16' }, { labels: [L('l1', 'errand')], progress })).toEqual({ labels: true, progressInHead: true, deadlineInRest: true, extra: false })
    expect(await place({ deadline: '2026-10-16' }, { progress })).toEqual({ labels: false, progressInHead: true, deadlineInRest: true, extra: false })
    expect(await place({}, { progress })).toEqual({ labels: false, progressInHead: true, deadlineInRest: false, extra: false })
  }))

  it('The slots come in the narrow line\'s reading order and take their named tracks; the other facts after them (sidebar-brand-and-row-grid D2)', () => atNoon(async () => {
    const r = await row({ due: { date: '2026-10-20' }, labels: ['l1'], estimate_minutes: 30, start: '2026-10-01' },
      { showProject: true, project: { id: 'p', name: 'Home', color: '#f00' } as unknown as Project, labels: [L('l1', 'errand')], blockedBy: 1, slotsOff: 'assignee' })
    const meta = r.container.querySelector('[data-row-meta="row"]')!
    expect([...meta.querySelectorAll('[data-row-cell]')].map((c) => c.getAttribute('data-row-cell'))).toEqual(['date', 'project', 'labels', 'estimate'])
    expect(meta.querySelector('[data-row-props]')!.getAttribute('data-row-props')).toBe('project')
    expect(meta.querySelector('[data-row-props]')!.getAttribute('data-slots-off')).toBe('assignee')
    expect([...meta.querySelectorAll('[data-row-rest] [data-row-item]')].map((c) => [...c.attributes].map((a) => a.name).find((n) => n !== 'data-row-item' && n.startsWith('data-')))).toEqual(['data-start', 'data-blocked'])
    await r.unmount()
  }))

  it('Tracked time stays one item: "35m / 1h" in the line, no second item', async () => {
    const r = await row({ estimate_minutes: 60 }, { tracked: 35 })
    const items = r.container.querySelectorAll('[data-estimate]')
    expect(items.length).toBe(1)
    expect(visibleText(items[0])).toBe('35m / 1h')
    expect(items[0].hasAttribute('data-tracked')).toBe(true)
    expect(r.container.querySelector('[data-row-counts] [data-tracked]')).toBeNull()
    await r.unmount()
  })

  it('Project in the column: one name, in its own cell with the project\'s dot', async () => {
    const r = await row({ estimate_minutes: 30 }, { showProject: true, project: { id: 'p', name: 'Home renovation', color: '#f00' } as unknown as Project })
    const names = r.container.querySelectorAll('[data-project]')
    expect(names.length).toBe(1)
    const cell = names[0].closest('[data-row-cell="project"]')!
    expect(cell.textContent).toBe('Home renovation')
    expect(names[0].className).toContain('text-muted')
    expect(names[0].className).not.toMatch(/\bbg-/)
    expect(cell.querySelector('[aria-hidden="true"]')).toBeTruthy()
    expect(r.container.querySelector('[data-row-trailing] [data-project]')).toBeNull()
    await r.unmount()
    // The row is its own size container, so the column follows the row's width, not the screen's.
    const only = await row({}, { showProject: true, project: { id: 'p', name: 'Home renovation', color: '#f00' } as unknown as Project })
    expect(only.container.querySelector('li')!.className).toContain('@container/row')
    await only.unmount()
  })

  it('Completed logbook rows show the section after the project and the assignee by full name', async () => {
    const project = { id: 'p', name: 'Home', color: '#f00' } as unknown as Project
    const r = await row({ project_id: 'p', section_id: 'sec', assignee_id: 'u2' },
      { showProject: true, project, section: 'Garden', assignee: 'Mei Lin', logbook: true })
    const cell = r.container.querySelector('[data-row-cell="project"]')!
    expect(cell.textContent).toContain('Home')
    expect(cell.textContent).toContain('Garden')
    expect(cell.querySelector('[data-project-section]')!.textContent).toBe('Garden')
    const a = r.container.querySelector('[data-row-cell="assignee"] [data-assignee]')!
    expect(a.textContent).toBe('Mei Lin')
    const css = (await import('../index.css?raw')).default
    expect(css).toContain('--slot-assignee: 6.5rem')
    await r.unmount()
    const bare = await row({}, { showProject: true, section: 'No section', assigneePlaceholder: 'Unassigned', logbook: true })
    expect(bare.container.querySelector('[data-project-section]')!.textContent).toBe('No section')
    expect(bare.container.querySelector('[data-assignee-placeholder]')!.textContent).toBe('Unassigned')
    await bare.unmount()
  })

  it('Inbox rows: a task without a project shows no "Inbox" word', async () => {
    const r = await row({}, { showProject: true })
    expect(r.container.textContent).not.toContain('Inbox')
    expect(r.container.querySelector('[data-project]')).toBeNull()
    await r.unmount()
  })

  it.each(['line', 'detailed'] as const)('uses the configured project icon in %s rows', async (layout) => {
    const project = { id: 'p', name: 'Home renovation', color: '#f00', icon: 'briefcase' } as Project
    const r = await row({ project_id: project.id }, { layout, showProject: true, project })
    const cell = r.container.querySelector('[data-row-cell="project"]')!
    expect(cell.querySelector('svg[data-icon="briefcase"][aria-hidden="true"]')).toBeTruthy()
    expect(cell.querySelector('.rounded-full')).toBeNull()
    expect(spokenText(cell)).toBe(project.name)
    await r.unmount()
  })

  it('keeps the project colour dot for an icon from a newer client', async () => {
    const project = { id: 'p', name: 'Home renovation', color: '#f00', icon: 'from-a-newer-release' } as Project
    const r = await row({ project_id: project.id }, { showProject: true, project })
    const cell = r.container.querySelector('[data-row-cell="project"]')!
    expect(cell.querySelector('svg')).toBeNull()
    expect(cell.querySelector<HTMLElement>('.rounded-full.bg-hue-solid')?.dataset.hue).toBe('red')
    expect(spokenText(cell)).toBe(project.name)
    await r.unmount()
  })

  // OpenSpec change multi-day-tasks, D5: the range takes the date's place, "until" the Started chip's.
  it('a span shows its range in place of the date, and "until" once begun, with no more items than before', () => atNoon(async () => {
    const items = (root: ParentNode) => root.querySelectorAll('[data-date], [data-start]').length
    const before = await row({ start: '2026-10-21', due: { date: '2026-10-24' }, span: true })
    expect(before.container.querySelector('[data-date]')!.textContent).toMatch(/21\s?–\s?24/)
    expect(before.container.querySelector('[data-start]')).toBeNull()
    await before.unmount()
    const deferred = await row({ start: '2026-10-21', due: { date: '2026-10-24' } })
    const plain = items(deferred.container)
    await deferred.unmount()
    const during = await row({ start: '2026-10-12', due: { date: '2026-10-16' }, span: true })
    expect(during.container.querySelector('[data-date]')!.textContent).toMatch(/12\s?–\s?16/)
    expect(visibleText(during.container.querySelector('[data-start]')!)).toMatch(/^until /)
    expect(items(during.container)).toBeLessThanOrEqual(plain)
    await during.unmount()
  }))

  it('the Someday item is left out in the Someday view and kept elsewhere', async () => {
    const inView = await row({ start: 'someday' }, { implied: { someday: true } })
    expect(inView.container.querySelector('[data-start]')).toBeNull()
    await inView.unmount()
    const later = await row({ start: 'someday' })
    expect(visibleText(later.container.querySelector('[data-start]')!)).toBe('Someday')
    await later.unmount()
  })

  it('Card content: the time leads the line, two label chips and "+1", the counts end the line, no column', () => atNoon(async () => {
    const labels = [L('l1', 'errand'), L('l2', 'call'), L('l3', 'home')]
    const r = await row({ due: { date: '2026-10-16', time: '10:00' }, estimate_minutes: 60, labels: ['l1', 'l2', 'l3'], description: 'x' }, { shape: 'card', timeColumn: true, labels })
    const meta = r.container.querySelector('[data-row-meta]')!
    expect(r.container.querySelector('[data-row-time]')).toBeNull()
    expect(meta.firstElementChild!.hasAttribute('data-date')).toBe(true)
    expect(visibleText(meta.firstElementChild!)).toContain('10:00')
    expect(r.container.querySelectorAll('[data-label-chip]').length).toBe(2)
    expect(meta.lastElementChild!.hasAttribute('data-row-counts')).toBe(true)
    expect(r.container.querySelector('[data-row-trailing]')).toBeNull()
    expect(r.container.querySelector('[data-row-actions]')).toBeNull()
    await r.unmount()
  }))

  it('the card property row (precision-boards-timeline D3): date, estimate and progress lead with icons (the progress with its ring, task-progress D2), the assignee ends it', () => atNoon(async () => {
    const r = await row({ due: { date: '2026-10-16' }, estimate_minutes: 45, assignee_id: 'u2' },
      { shape: 'card', progress: { done: 2, total: 5 }, assignee: 'Mia' })
    const meta = r.container.querySelector('[data-row-meta="card"]')!
    const items = [...meta.children]
    expect(items[0].hasAttribute('data-date')).toBe(true)
    expect(items[0].querySelector('[data-icon="calendar-days"]')).not.toBeNull()
    expect(items[1].hasAttribute('data-estimate')).toBe(true)
    expect(items[1].querySelector('[data-icon="clock"]')).not.toBeNull()
    expect(items[2].hasAttribute('data-progress')).toBe(true)
    expect(visibleText(items[2])).toBe('2/5')
    expect(items[2].querySelector('svg[data-progress-ring][width="12"]')).not.toBeNull()
    expect(meta.lastElementChild!.hasAttribute('data-row-assignee')).toBe(true)
    // The progress is not repeated among the counts, and the title may wrap to two lines.
    expect(r.container.querySelector('[data-row-counts] [data-progress]')).toBeNull()
    expect(r.container.querySelector('[data-row-title]')!.className).toContain('line-clamp-2')
    await r.unmount()
  }))
})

describe('time column (rows-v2 D2, D3)', () => {
  const row = (over: Partial<Task>, extra: Partial<TaskRowProps> = {}) =>
    render(<ul><TaskRow task={task(over)} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} timeColumn {...extra} /></ul>)
  const atNoon = async <T,>(fn: () => Promise<T>) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
    try { return await fn() } finally { vi.useRealTimers() }
  }

  it('A day scans as a schedule: the column sits between the checkbox and the title at the shared width, empty for an untimed row', () => atNoon(async () => {
    const timed = await row({ due: { date: '2026-10-14', time: '09:00' } }, { implied: { date: '2026-10-14' } })
    const cell = timed.container.querySelector('[data-row-time]')!
    expect(cell.previousElementSibling!.hasAttribute('data-row-controls')).toBe(true)
    expect(cell.nextElementSibling!.hasAttribute('data-row-open')).toBe(true)
    expect(cell.className).toContain('w-(--row-time-w)')
    expect(visibleText(cell)).toBe('09:00')
    expect(cell.querySelector('[data-time]')!.className).toContain('text-accent')
    expect(cell.querySelector('[data-time]')!.className).toContain('tabular-nums')
    // The line never repeats the time.
    expect(timed.container.querySelector('[data-date]')).toBeNull()
    await timed.unmount()
    const untimed = await row({ due: { date: '2026-10-14' } }, { implied: { date: '2026-10-14' } })
    expect(untimed.container.querySelector('[data-row-time]')!.textContent).toBe('')
    await untimed.unmount()
  }))

  it('No column for an untimed list: titles start right after the checkbox', async () => {
    const r = await row({}, { timeColumn: false })
    expect(r.container.querySelector('[data-row-time]')).toBeNull()
    await r.unmount()
  })

  it('Deadline in the column: "3d" in the warning tone, not repeated in the line', () => atNoon(async () => {
    const r = await row({ deadline: '2026-10-17' })
    const cell = r.container.querySelector('[data-row-time]')!
    expect(visibleText(cell)).toBe('3d')
    expect(cell.querySelector('[data-deadline]')!.className).toContain('text-warning')
    expect(r.container.querySelectorAll('[data-deadline]').length).toBe(1)
    expect(r.container.querySelector('[data-row-meta]')).toBeNull()
    await r.unmount()
  }))

  it('Time and deadline: the time in the column, the countdown with its hourglass in the line', () => atNoon(async () => {
    const r = await row({ due: { date: '2026-10-14', time: '10:00' }, deadline: '2026-10-17' })
    expect(visibleText(r.container.querySelector('[data-row-time]')!)).toBe('10:00')
    const line = r.container.querySelector('[data-row-meta] [data-deadline]')!
    expect(visibleText(line)).toBe('3d')
    expect(line.querySelector('svg')).toBeTruthy()
    // Elsewhere than Today the day's words stay, without the time.
    expect(visibleText(r.container.querySelector('[data-date]')!)).toBe('Today')
    await r.unmount()
  }))

  it('Overdue time: the column and the date in the danger tone', () => atNoon(async () => {
    const r = await row({ due: { date: '2026-10-13', time: '18:00' } })
    expect(r.container.querySelector('[data-row-time] [data-time]')!.className).toContain('text-danger')
    expect(r.container.querySelector('[data-date]')!.className).toContain('text-danger')
    await r.unmount()
  }))

  it('Width follows the time format: switching to 12-hour widens every column at once, through one CSS variable', async () => {
    const { rowTimeWidth } = await import('../lib/rowTime')
    const { setUserPref } = await import('../lib/userPrefs')
    const { DateTimePrefsProvider } = await import('./DateTimePrefsProvider')
    expect(rowTimeWidth(false)).toBe('3.25rem')
    expect(rowTimeWidth(true)).toBe('4.75rem')
    await setUserPref('time_format', '24h')
    const r = await render(<DateTimePrefsProvider><ul><TaskRow task={task({ due: { date: '2030-01-01', time: '21:00' } })} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} timeColumn /></ul></DateTimePrefsProvider>)
    await waitFor(() => document.documentElement.style.getPropertyValue('--row-time-w') === '3.25rem')
    await setUserPref('time_format', '12h')
    await waitFor(() => document.documentElement.style.getPropertyValue('--row-time-w') === '4.75rem')
    await waitFor(() => /9:00\s?PM/i.test(r.container.querySelector('[data-row-time]')!.textContent ?? ''))
    await r.unmount()
    const { setDateTime } = await import('../lib/dates')
    setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
  })
})

describe('a web address in the title (inbox-row-polish D3)', () => {
  const long = 'Read https://example.com/a/very/long/path/that/does/not/fit/segmentsegmentsegmentsegment?ref=x'
  const row = (title: string) => render(<ul><TaskRow task={task({ title })} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} /></ul>)

  it('A long address: the row shows it short, the full title is the tooltip', async () => {
    const r = await row(long)
    const shown = r.container.querySelector<HTMLElement>('[data-row-title]')!
    expect(visibleText(shown)).toBe('Read example.com/…/segmentsegmentsegmentseg…')
    // The tooltip carries the full title even when the line is not cut.
    expect(shown.getAttribute('data-tip')).toBe(long)
    await r.unmount()
  })

  it('Host only', async () => {
    const r = await row('Check https://www.example.org')
    expect(visibleText(r.container.querySelector('[data-row-title]')!)).toBe('Check example.org')
    await r.unmount()
  })

  it('Screen reader: named by the text it shows, described with the full title', async () => {
    const r = await row(long)
    const open = r.container.querySelector<HTMLElement>('[data-row-open]')!
    expect(spokenText(open)).toContain('Read example.com/…/segmentsegmentsegmentseg…')
    expect(open.getAttribute('aria-description')).toBe(long)
    await r.unmount()
  })

  it('a title without an address has no extra tooltip or description', async () => {
    const r = await row('Water the plants')
    expect(r.container.querySelector('[data-row-open]')!.hasAttribute('aria-description')).toBe(false)
    expect(r.container.querySelector('[data-row-title]')!.hasAttribute('data-tip')).toBe(false)
    await r.unmount()
  })
})

describe('revealed row actions (rows-v2 D7)', () => {
  const row = (extra: Partial<TaskRowProps> = {}) =>
    render(<ul><TaskRow task={task({ priority: 3 })} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} {...extra} /></ul>)

  it('three real buttons after the open control, shown only on a fine pointer from 768 px, revealed on hover and on their own focus', async () => {
    const r = await row({ onMore: () => {}, progress: { done: 1, total: 2 } })
    const cluster = r.container.querySelector('[data-row-actions]')!
    expect([...cluster.querySelectorAll('[data-row-action]')].map((b) => b.getAttribute('data-row-action'))).toEqual(['schedule', 'priority', 'more'])
    for (const cls of ['hidden', 'md:pointer-fine:flex', 'opacity-0', 'group-hover:opacity-100', 'focus-within:opacity-100', 'has-[[aria-expanded=true]]:opacity-100']) expect(cluster.className.split(/\s+/)).toContain(cls)
    // The trailing group fades in its place but stays heard.
    const trailing = r.container.querySelector('[data-row-trailing]')!
    expect(trailing.className).toContain('md:pointer-fine:group-hover:opacity-0')
    expect(trailing.hasAttribute('aria-hidden')).toBe(false)
    // Tab order: open control, then Schedule, Priority, More.
    const order = [...r.container.querySelectorAll('li button')].map((b) => b.getAttribute('data-row-action') ?? (b.hasAttribute('data-row-open') ? 'open' : 'check'))
    expect(order).toEqual(['check', 'open', 'schedule', 'priority', 'more'])
    await r.unmount()
  })

  it('after j no action is shown; after Tab the first action has focus and the actions are shown (inbox-row-polish D1)', async () => {
    const r = await row({ onMore: () => {} })
    const cluster = r.container.querySelector<HTMLElement>('[data-row-actions]')!
    const open = r.container.querySelector<HTMLElement>('[data-row-open]')!
    // The cursor is focus on the open control: nothing reveals the cluster from the row's focus any more.
    expect(cluster.className).not.toMatch(/group-focus-within/)
    const trailing = r.container.querySelector('[data-row-trailing]')!
    expect(trailing.className).not.toMatch(/group-focus-within/)
    expect(trailing.className).toContain('md:pointer-fine:group-has-[[data-row-actions]:focus-within]:opacity-0')
    await act(async () => { open.focus() })
    expect(cluster.contains(document.activeElement)).toBe(false)
    // Tab from the open control lands on the first action, inside the cluster, which then shows.
    const order = [...r.container.querySelectorAll<HTMLElement>('li button')]
    const next = order[order.indexOf(open as HTMLButtonElement) + 1]
    expect(next.getAttribute('data-row-action')).toBe('schedule')
    await act(async () => { next.focus() })
    expect(cluster.contains(document.activeElement)).toBe(true)
    await r.unmount()
  })

  it('Shift+Tab back to the open control hides them', async () => {
    const r = await row({ onMore: () => {} })
    const cluster = r.container.querySelector<HTMLElement>('[data-row-actions]')!
    const open = r.container.querySelector<HTMLElement>('[data-row-open]')!
    await act(async () => { cluster.querySelector<HTMLElement>('[data-row-action="schedule"]')!.focus() })
    expect(cluster.contains(document.activeElement)).toBe(true)
    await act(async () => { open.focus() })
    expect(cluster.contains(document.activeElement)).toBe(false)
    await r.unmount()
  })

  it('keyboard focus marks the row, not the title (inbox-row-polish D2)', async () => {
    const css = (await import('../index.css?raw')).default.replace(/\s+/g, ' ')
    expect(css).toContain('li[data-task-id] [data-row-open]:focus-visible, html:root[data-contrast="high"] li[data-task-id] [data-row-open]:focus-visible { outline: none; }')
    expect(css).toContain('li[data-task-id]:has([data-row-open]:focus-visible:not([data-tap])):not(:has(li [data-row-open]:focus-visible)) { outline: 2px solid var(--color-focus); outline-offset: -2px; }')
    // The selected row keeps its fill and bar; the ring is drawn inside the row, around them.
    expect(css).toContain('.row-selected::before {')
    expect(css).toContain('li[data-task-id].row-selected:has([data-row-open]:focus-visible:not([data-tap])):not(:has(li [data-row-open]:focus-visible))::before { inset-inline-start: 3px; }')
    const r = await row({})
    expect(r.container.querySelector('li')!.className).toContain('rounded-control')
    await r.unmount()
  })

  it('no actions for a viewer, on a card, while editing inline, or where the screen has its own controls', async () => {
    for (const extra of [{ readOnly: true }, { shape: 'card' as const }, { inline: <span /> }, { actions: false }]) {
      const r = await row(extra)
      expect(r.container.querySelector('[data-row-actions]')).toBeNull()
      await r.unmount()
    }
  })

  it('More is offered only where the list has a row menu', async () => {
    const r = await row({})
    expect(r.container.querySelector('[data-row-action="more"]')).toBeNull()
    await r.unmount()
  })

  it('Esc on an action returns focus to the open control', async () => {
    const r = await row({ onMore: () => {} })
    const more = r.container.querySelector<HTMLButtonElement>('[data-row-action="more"]')!
    await act(async () => { more.focus() })
    await act(async () => { more.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(document.activeElement).toBe(r.container.querySelector('[data-row-open]'))
    await r.unmount()
  })

  it('Priority from the row writes the change through the op log', async () => {
    const { click } = await import('../ui/test-utils')
    const id = await createTask({ title: 'Ring', priority: 3 })
    const stored = (await db.tasks.get(id))!
    const r = await render(<ul><TaskRow task={stored} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} /></ul>)
    await click(r.container.querySelector('[data-row-action="priority"]')!)
    const p1 = [...document.querySelectorAll('[role^="menuitem"]')].find((el) => el.textContent?.includes('P1'))!
    await click(p1)
    await waitFor(async () => (await db.tasks.get(id))!.priority === 1, 'P1 written')
    expect((await db.tasks.get(id))!.priority).toBe(1)
    expect(await db.outbox.count()).toBeGreaterThan(0)
    await r.unmount()
  })
})

describe('completion feedback (8.2) and the shared checkbox slot (8.3)', () => {
  const stubMotion = (reduce: boolean) => {
    const original = window.matchMedia
    window.matchMedia = ((q: string) => ({
      matches: q.includes('prefers-reduced-motion') ? reduce : false, media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
    return () => { window.matchMedia = original }
  }

  it('completes at once: the write never waits for the animation, with or without reduced motion (motion-v2 D2)', async () => {
    const { click } = await import('../ui/test-utils')
    for (const reduce of [false, true]) {
      const restore = stubMotion(reduce)
      try {
        let toggled = 0
        const r = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => { toggled++ }} onOpen={() => {}} /></ul>)
        await click(r.container.querySelector('button[aria-label="Complete Task"]')!)
        expect(toggled).toBe(1)
        await r.unmount()
      } finally { restore() }
    }
  })

  it('a departing row is done, hidden from assistive technology, inert and has no task id; rolled and restored rows are marked', async () => {
    const leave = await render(<ul><TaskRow task={task({})} motion="leave" selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} /></ul>)
    const li = leave.container.querySelector('li')!
    expect(li.getAttribute('data-departing')).toBe('t')
    expect(li.hasAttribute('data-task-id')).toBe(false)
    expect(li.getAttribute('aria-hidden')).toBe('true')
    expect(li.hasAttribute('inert')).toBe(true)
    // The check mark shows done while the sequence plays.
    expect(li.querySelector('[data-check-mark] svg')).not.toBeNull()
    // Measured where the browser cannot animate the collapse from auto itself (incremental-list-updates).
    if (!CSS.supports('interpolate-size', 'allow-keywords')) expect(li.style.getPropertyValue('--row-h')).toMatch(/px$/)
    await leave.unmount()
    const rolled = await render(<ul><TaskRow task={task({})} motion="rolled" selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} /></ul>)
    expect(rolled.container.querySelector('li')!.hasAttribute('data-rolled')).toBe(true)
    expect(rolled.container.querySelector('li')!.getAttribute('data-task-id')).toBe('t')
    await rolled.unmount()
    const restored = await render(<ul><TaskRow task={task({})} motion="restored" selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} /></ul>)
    expect(restored.container.querySelector('li')!.hasAttribute('data-restored')).toBe(true)
    await restored.unmount()
  })

  it('without a selection in progress the circle is the only box: hover and focus never swap in the selection box', async () => {
    let toggled = 0
    const r = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => { toggled++ }} onOpen={() => {}} onTick={() => {}} /></ul>)
    const complete = r.container.querySelector('button[aria-label="Complete Task"]')!
    expect(complete.className).not.toMatch(/invisible/)
    const tickLabel = r.container.querySelector('[data-tick]')!.closest('label')!
    expect(tickLabel.className).toMatch(/\bhidden\b/)
    // Only one display utility: `inline-flex` beside `hidden` would win and cover the circle.
    expect(tickLabel.className).not.toMatch(/inline-flex/)
    expect(tickLabel.className).not.toMatch(/group-hover|group-focus-within/)
    await r.rerender(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => { toggled++ }} onOpen={() => {}} onTick={() => {}} showCheckbox /></ul>)
    expect(r.container.querySelector('button[aria-label="Complete Task"]')!.className).toMatch(/invisible/)
    expect(r.container.querySelector('[data-tick]')!.closest('label')!.className).toMatch(/inline-flex/)
    expect(r.container.querySelector('[data-tick]')!.closest('label')!.className).not.toMatch(/\bhidden\b/)
    expect(toggled).toBe(0)
    await r.unmount()
  })

  it('the selection box lives in the same slot as the task checkbox, so the title keeps its place', async () => {
    const r = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onTick={() => {}} /></ul>)
    const li = r.container.querySelector('[data-task-id]')!
    const slot = li.querySelector('[data-row-controls]')!
    expect(slot.querySelector('button[aria-label="Complete Task"]')).toBeTruthy()
    expect(slot.querySelector('[data-tick]')).toBeTruthy()
    // Leading slot, the one control slot, the title, then the trailing group that keeps the actions' width: nothing is inserted on hover or tick.
    const children = [...li.children].map((c) => (c.hasAttribute('data-leading-slot') ? 'slot' : c.hasAttribute('data-row-controls') ? 'controls' : c.hasAttribute('data-row-actions') ? 'actions' : c.hasAttribute('data-row-trailing') ? 'trailing' : c.tagName.toLowerCase()))
    expect(children).toEqual(['slot', 'controls', 'button', 'trailing', 'actions'])
    await r.rerender(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onTick={() => {}} ticked showCheckbox /></ul>)
    const after = [...r.container.querySelector('[data-task-id]')!.children].map((c) => (c.hasAttribute('data-leading-slot') ? 'slot' : c.hasAttribute('data-row-controls') ? 'controls' : c.hasAttribute('data-row-actions') ? 'actions' : c.hasAttribute('data-row-trailing') ? 'trailing' : c.tagName.toLowerCase()))
    expect(after).toEqual(children)
    expect(r.container.querySelector('[data-row-controls]')!.hasAttribute('data-selecting')).toBe(true)
    await r.unmount()
  })
})

// The touch grip and the rules that keep a held row from selecting words
// (task-row-context-menu follow-up, bulk-actions on touch).
describe('the touch grip', () => {
  it('renders for a selectable row only, coarse-hidden, and owns its own press', async () => {
    const rowDown = vi.fn()
    const gripDown = vi.fn()
    const gripClick = vi.fn()
    const r = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onTick={() => {}} onPointerDown={rowDown} onGripDown={gripDown} onGripClick={gripClick} /></ul>)
    const grip = r.container.querySelector<HTMLElement>('[data-row-grip]')!
    // Hidden until a coarse pointer is the primary one; a fine pointer drags the row anywhere.
    expect(grip.className).toMatch(/\bhidden\b/)
    expect(grip.className).toMatch(/pointer-coarse:flex/)
    const button = grip.querySelector('button')!
    expect(button.className).toMatch(/\btouch-none\b/)
    expect(button.className).toMatch(/select-none/)
    expect(button.className).toMatch(/touch-target/)
    expect(button.getAttribute('aria-label')).toBe('Select Task')
    // Pressed on touch (touch-pressed-states): the grip and the checkbox show the selected
    // surface, kept inside their 44 px targets so it does not cover the title beside them.
    for (const control of [button, r.container.querySelector('button[aria-label="Complete Task"]')!]) {
      expect(control.className).toContain('press-selected')
      expect(control.className).toContain('press-inset')
    }
    expect(button.getAttribute('aria-pressed')).toBe('false')
    // The press stops at the grip: the row's own swipe/drag/hold handler never sees it.
    await act(async () => { button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'touch', clientX: 5, clientY: 5 })) })
    expect(gripDown).toHaveBeenCalledTimes(1)
    expect(rowDown).not.toHaveBeenCalled()
    // A tap is the button's own click: the row's open handler must not also fire.
    await act(async () => { button.click() })
    expect(gripClick).toHaveBeenCalledTimes(1)
    expect(r.container.querySelector('[data-ticked]')).toBeNull()
    await r.unmount()
  })

  it('on touch the fold arrow, the checkbox and the grip each have a target of their own (phone-row-controls)', async () => {
    const r = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} hasChildren onToggleCollapse={() => {}} onToggle={() => {}} onOpen={() => {}} onTick={() => {}} onGripDown={() => {}} onGripClick={() => {}} /></ul>)
    const fold = r.container.querySelector<HTMLElement>('[data-leading-slot] button')!
    // 44 px that end where the checkbox's begin (its -m-3 around the circle, 24 px of lead after the slot) and reach back over the indent (list-alignment D1).
    for (const cls of ['pointer-coarse:w-11', 'pointer-coarse:h-11', 'pointer-coarse:end-[calc(0.75rem-var(--row-lead))]', 'pointer-coarse:justify-end']) expect(fold.className).toContain(cls)
    // With a mouse it hangs before the circle, 4 px clear of it, and the slot takes no width.
    expect(fold.className).toContain('end-[calc(0.25rem-var(--row-lead))]')
    // The app's focus ring: around the button with a mouse, around the glyph's circle on touch.
    expect(fold.className).toContain('focus-visible:outline-focus')
    expect(fold.className).toContain('pointer-coarse:focus-visible:outline-transparent')
    expect(r.container.querySelector('[data-leading-slot]')!.className).toContain('row-lead')
    expect(fold.className).not.toContain('-mx-3.5')
    // Its pressed circle is the glyph's, not the target's, and the press does not dim it.
    const mark = fold.querySelector<HTMLElement>('[data-fold-mark]')!
    expect(mark.className).toContain('pointer-coarse:group-focus-visible/fold:outline-focus')
    expect(mark.className).toContain('pointer-coarse:group-active/fold:bg-selected')
    expect(mark.className).toContain('pointer-events-none')
    expect(fold.className).toContain('pointer-coarse:active:animate-none')
    expect(r.container.querySelector('button[aria-label="Complete Task"]')!.className).toContain('pointer-coarse:-m-3')
    // The grip's target ends inside the row, 4 px from its edge.
    expect(r.container.querySelector('[data-row-grip]')!.className).toMatch(/\bme-1\b/)
    await r.unmount()
  })

  it('is absent where there is nothing to select: no onTick, no drag, or read-only', async () => {
    const down = vi.fn()
    const bare = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onGripDown={down} onGripClick={() => {}} /></ul>)
    expect(bare.container.querySelector('[data-row-grip]')).toBeNull()
    await bare.unmount()
    const viewer = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onTick={() => {}} readOnly onGripDown={down} onGripClick={() => {}} /></ul>)
    expect(viewer.container.querySelector('[data-row-grip]')).toBeNull()
    await viewer.unmount()
  })

  it('a held row never selects words, and the selection box is ours on every device', async () => {
    const css = (await import('../index.css?raw')).default
    // The row body is unselectable on a coarse pointer — the source of the Android
    // word-selection — with form controls exempt so the inline editor still selects.
    // The callout is off with it (#1346): without `-webkit-touch-callout: none` iOS's
    // long-press recognizer fires on the body and cancels the drag's pointer mid-hold,
    // so a hold on the row body often selected text or did nothing instead of dragging,
    // while the grip (a button, already callout-off) worked. Keep both on the one rule.
    expect(css).toMatch(/li\[data-task-id\] \{ -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; \}/)
    expect(css).toMatch(/li\[data-task-id\] :is\(input, textarea, \[contenteditable="true"\]\) \{ -webkit-user-select: text; user-select: text; \}/)
    // The reading text inside an expanded row keeps its callout, so a link in notes still
    // offers its long-press menu.
    expect(css).toMatch(/li\[data-task-id\] \[data-row-details\] \{ -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; \}/)
    // The box is drawn by the app, not the platform: no native control's sizing or offset.
    expect(css).toMatch(/\.row-tick \{\s*appearance: none;/)
    expect(css).toMatch(/\.row-tick:checked \{[^}]*--ot-accent/)
    const r = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onTick={() => {}} showCheckbox /></ul>)
    const input = r.container.querySelector<HTMLInputElement>('[data-tick]')!
    expect(input.className).toMatch(/row-tick/)
    // The same 20 px as the completion circle's mark: one slot, one size, every device.
    expect(input.className).toMatch(/size-5/)
    await r.unmount()
  })
})

// Task origins (OpenSpec change task-origin, task-list-presentation "Metadata language").
describe('origin chip', () => {
  const issue = { kind: 'issue' as const, provider: 'github', id: 'o/r#7', url: 'https://github.com/o/r/issues/7' }
  const row = (over: Partial<Task>, extra: Partial<TaskRowProps> = {}) =>
    render(<ul><TaskRow task={task(over)} selected={false} showProject={false} onToggle={() => {}} onOpen={extra.onOpen ?? (() => {})} {...extra} /></ul>)

  {
    it('an issue chip is a link to the issue whose click does not open the row', async () => {
      const onOpen = vi.fn()
      const r = await row({ origin: issue }, { onOpen })
      const chip = r.container.querySelector<HTMLAnchorElement>('a[data-origin]')!
      expect(chip.getAttribute('href')).toBe(issue.url)
      expect(chip.target).toBe('_blank')
      expect(chip.rel).toBe('noopener noreferrer')
      expect(chip.getAttribute('aria-label')).toBe('Opens the source o/r#7')
      expect(visibleText(chip)).toBe('o/r#7')
      // A link never sits inside the row's open button.
      expect(chip.closest('[data-row-open]')).toBeNull()
      chip.addEventListener('click', (e) => e.preventDefault())
      chip.click()
      expect(onOpen).not.toHaveBeenCalled()
      await r.unmount()
    })
  }

  it('the chip is quiet like the counts and never one of the metadata items of a row', async () => {
    const r = await row({ origin: issue, estimate_minutes: 30 }, { progress: { done: 1, total: 2 } })
    const trailing = r.container.querySelector('li > [data-row-trailing]')!
    expect(trailing.querySelector('[data-origin]')).toBeTruthy()
    expect(trailing.querySelector('[data-origin] .text-faint')!.className).toContain('group-hover:text-muted')
    expect(r.container.querySelector('[data-row-meta] [data-origin]')).toBeNull()
    await r.unmount()
  })

  it('an email origin reads "Email" with the at sign, is not a link and never shows the Message-ID', async () => {
    const r = await row({ origin: { kind: 'email', id: '<a1@mail.example>' } })
    const chip = r.container.querySelector('[data-origin="email"]')!
    expect(chip.tagName).toBe('SPAN')
    expect(r.container.querySelector('a[data-origin]')).toBeNull()
    expect(visibleText(chip)).toBe('Email')
    expect(spokenText(chip)).toBe('From Email')
    expect(r.container.textContent).not.toContain('a1@mail.example')
    await r.unmount()
  })

  it('a task without an origin has no chip; the card variant shows it, with the page title as tooltip', async () => {
    const bare = await row({}, { shape: 'card' })
    expect(bare.container.querySelector('[data-origin]')).toBeNull()
    await bare.unmount()
    const card = await row({ origin: { kind: 'url', url: 'https://example.org/post', title: 'Interesting article' } }, { shape: 'card' })
    const chip = card.container.querySelector<HTMLAnchorElement>('a[data-origin="url"]')!
    expect(visibleText(chip)).toBe('example.org')
    // The stored page title is the chip's tooltip, never a second line.
    await act(async () => { chip.focus() })
    expect(document.querySelector('[data-tooltip]')?.textContent).toBe('Interesting article')
    await card.unmount()
  })

  it('an undecryptable origin shows no chip', async () => {
    const r = await row({ origin: '[Cannot decrypt]' })
    expect(r.container.querySelector('[data-origin]')).toBeNull()
    await r.unmount()
  })

  // A task's link in its row (row-link, GitHub issue 2464).
  const attach = (over: Record<string, unknown>) => db.attachments.put({
    id: 'l1', task_id: 't', comment_id: null, author_id: 'u', name: 'Design spec', mime: 'text/uri-list', size: 0, sha256: '',
    url: 'https://docs.example.com/spec', encrypted: false, created_at: 1, uploaded_at: null, deleted_at: null, ...over,
  } as never)

  it('a task without an origin shows its first link, which opens the page and not the task', async () => {
    await attach({})
    const onOpen = vi.fn()
    const r = await row({}, { onOpen })
    await waitFor(() => !!r.container.querySelector('a[data-origin="attachment"]'), 'the link chip')
    const chip = r.container.querySelector<HTMLAnchorElement>('a[data-origin="attachment"]')!
    expect(chip.getAttribute('href')).toBe('https://docs.example.com/spec')
    expect(chip.target).toBe('_blank')
    expect(chip.rel).toBe('noopener noreferrer')
    // The name holds the words the item shows (WCAG 2.5.3 Label in Name).
    expect(chip.getAttribute('aria-label')).toBe('Open link Design spec, docs.example.com')
    expect(visibleText(chip)).toBe('docs.example.com')
    expect(chip.closest('[data-row-open]')).toBeNull()
    chip.addEventListener('click', (e) => e.preventDefault())
    chip.click()
    expect(onOpen).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('the origin wins over a link, and a link that is not http(s) or sits on a comment is not shown', async () => {
    await attach({})
    const withOrigin = await row({ origin: issue })
    await waitFor(() => !!withOrigin.container.querySelector('a[data-origin="issue"]'))
    expect(withOrigin.container.querySelector('[data-origin="attachment"]')).toBeNull()
    await withOrigin.unmount()
    await attach({ url: 'javascript:alert(1)' })
    await attach({ id: 'l2', url: 'https://example.org/c', comment_id: 'c1' })
    const bare = await row({})
    // The rows read one shared map, which still holds the first test's link until the query answers.
    await waitFor(() => !bare.container.querySelector('[data-origin]') && !!bare.container.querySelector('[data-attachments]'), 'the link to leave the row')
    await bare.unmount()
  })
})

// The title comes first on a phone (row-title-first-on-phones, GitHub issue 844): an
// imported task's id never takes the row, and nothing at the row's end or beside the
// title squeezes it. happy-dom does not lay out container queries, so the phone rules
// are read from index.css; the story Screens/Task row ImportedOrigins shows them at 375 px.
describe('a narrow row keeps its title (issue 844)', () => {
  const title = 'Küche aufräumen und den Kühlschrank abtauen, bevor die Familie kommt'
  const todoist = { kind: 'import' as const, provider: 'todoist', id: 'dfc92cb10aed05a4:1' }
  const row = (over: Partial<Task>, extra: Partial<TaskRowProps> = {}) =>
    render(<ul><TaskRow task={task({ title, ...over })} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onExpand={() => {}} {...extra} /></ul>)
  /** The rules of the phone's one-line row: under 48 rem of screen and 40 rem of row. */
  const phoneRules = () => {
    const start = css.indexOf('@media screen and (width < 48rem) {\n  .row-pad')
    const block = css.slice(start, css.indexOf('\n}\n', start))
    return block.slice(block.indexOf('@container row (width < 40rem)'))
  }

  it('an imported origin without a link shows nothing in the row: the whole title, no raw id', async () => {
    const r = await row({ origin: todoist, due: { date: '2026-11-04' }, recurrence: 'every week' })
    const li = r.container.querySelector('[data-task-id]')!
    expect(li.querySelector('[data-row-title]')!.textContent).toBe(title)
    expect(li.querySelector('[data-origin]')).toBeNull()
    expect(li.textContent).not.toContain('dfc92cb10aed05a4')
    await r.unmount()
    // A card neither.
    const card = await row({ origin: todoist }, { shape: 'card' })
    expect(card.container.querySelector('[data-origin]')).toBeNull()
    expect(card.container.textContent).not.toContain('dfc92cb10aed05a4')
    await card.unmount()
  })

  it('an imported origin with a link is its icon only, named by its app, never its id (issue 945)', async () => {
    const trello = { kind: 'import' as const, provider: 'trello', id: '5f3a9c1e2b7d4a00', url: 'https://trello.com/c/AbCd1234' }
    const r = await row({ origin: trello })
    const chip = r.container.querySelector<HTMLAnchorElement>('li > [data-row-trailing] a[data-origin="import"]')!
    expect(chip.getAttribute('href')).toBe(trello.url)
    expect(visibleText(chip)).toBe('')
    expect(chip.getAttribute('aria-label')).toBe('Imported from Trello')
    expect(r.container.innerHTML).not.toContain('5f3a9c1e2b7d4a00')
    await r.unmount()
  })

  it('on a phone the row\'s trailing origin gives way; under 30 rem of row any origin is its icon', () => {
    expect(phoneRules()).toMatch(/\[data-row-trailing\] \{ display: none; \}/)
    const narrow = css.slice(css.indexOf('@container row (width < 30rem) {'))
    expect(narrow.slice(0, narrow.indexOf('\n}\n'))).toMatch(/\[data-row-trailing\] \[data-origin-text\] \{ position: absolute; width: 1px;/)
  })
})

// After a Todoist import (GitHub issue 945): no import id anywhere in a row, a card or
// what a screen reader hears, and the row's end one width from 40 rem, so the date and
// label cells line up whether a row has an origin or not. happy-dom does not lay out
// container queries: the width rule is read from index.css, and scripts/ui-check/
// alignment.spec.ts measures the story Screens/Task row ImportedAlignment at 1280, 768 and 390 px.
describe('imported tasks in a list (issue 945)', () => {
  const imports = [
    { kind: 'import' as const, provider: 'todoist', id: 'dfc92cb10aed05a4:1' },
    { kind: 'import' as const, provider: 'trello', id: '5f3a9c1e2b7d4a00', url: 'https://trello.com/c/AbCd1234' },
    { kind: 'import' as const, provider: 'ticktick', id: '6f1a2b3c4d' },
    { kind: 'import' as const, id: 'no-provider-key-77' },
  ]
  for (const origin of imports) {
    for (const shape of ['row', 'card'] as const) {
      it(`a ${shape} never shows or reads out the ${origin.provider ?? 'unnamed'} import id`, async () => {
        const r = await render(<ul><TaskRow task={task({ title: 'Imported task', origin, due: { date: '2026-11-04' } })} shape={shape} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onExpand={() => {}} /></ul>)
        expect(r.container.innerHTML).not.toContain(origin.id)
        expect(spokenText(r.container)).not.toContain(origin.id)
        await r.unmount()
      })
    }
  }

  it('every list row has the trailing slot, with an origin or without, and from 40 rem it is one fixed width', async () => {
    const issue = { kind: 'issue' as const, provider: 'github', id: 'o/r#7', url: 'https://github.com/o/r/issues/7' }
    for (const origin of [null, imports[0], imports[1], issue]) {
      const r = await render(<ul><TaskRow task={task({ title: 'A task', origin, due: { date: '2026-11-04' } })} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} /></ul>)
      expect(r.container.querySelector('li > [data-row-trailing]')).toBeTruthy()
      await r.unmount()
    }
    const start = css.indexOf('/* The row\'s end is one width from 40 rem')
    const block = css.slice(css.indexOf('@container row (width >= 40rem) {', start), css.indexOf('\n}\n', start))
    expect(block).toMatch(/\[data-row-trailing\] \{ flex: none; width: 6rem; \}/)
  })
})

describe('calmer hover and selection (ux-feedback-2 D5)', () => {
  const twoLine = task({ estimate_minutes: 30, due: { date: '2026-10-22', time: '09:00' }, priority: 2 })

  it('Hover over a two-line row: only the row\'s neutral tint; nothing in the metadata line reacts to hover', async () => {
    const r = await render(<ul><TaskRow task={twoLine} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} /></ul>)
    const li = r.container.querySelector('[data-task-id]')!
    expect(li.className).toContain('row-hover')
    expect(li.className).not.toMatch(/\bhover:(bg|ring|border|shadow)/)
    const meta = r.container.querySelector('[data-row-meta]')!
    for (const el of [meta, ...meta.querySelectorAll('*')]) expect(String(el.getAttribute('class') ?? '')).not.toMatch(/(^|\s)(group-)?hover:/)
    await r.unmount()
  })

  it('Hover over the selected row adds nothing: the selected row has no hover style of its own', async () => {
    const r = await render(<ul><TaskRow task={twoLine} selected showProject={false} onToggle={() => {}} onOpen={() => {}} /></ul>)
    const li = r.container.querySelector('[data-task-id]')!
    expect(li.className).toContain('row-selected')
    expect(li.className).not.toContain('row-hover')
    expect(li.className).not.toMatch(/\bhover:/)
    await r.unmount()
  })
})

describe('the row\'s empty area (row-and-cursor D1)', () => {
  const parent = task({ id: 'p', title: 'Plan trip', priority: 2 })
  async function mount(extra: Partial<TaskRowProps> = {}) {
    const onOpen = vi.fn(), onToggle = vi.fn(), onTick = vi.fn(), onToggleCollapse = vi.fn()
    const r = await render(<ul><TaskRow task={parent} selected={false} showProject={false} onToggle={onToggle} onOpen={onOpen} onTick={onTick}
      hasChildren onToggleCollapse={onToggleCollapse} {...extra} /></ul>)
    return { r, onOpen, onToggle, onTick, onToggleCollapse }
  }
  const click = (el: Element, init: MouseEventInit = {}) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init })) })

  it('a click on the row itself opens the task with no event, so the list skips the inline editor', async () => {
    const { r, onOpen } = await mount()
    await click(r.container.querySelector('[data-task-id]')!)
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onOpen.mock.calls[0][0]).toBeUndefined()
    await r.unmount()
  })

  it('the leading slot and the trailing group are empty area too', async () => {
    const { r, onOpen } = await mount({ hasChildren: false, project: { id: 'h', name: 'Home' } as Project, showProject: true })
    await click(r.container.querySelector('[data-leading-slot]')!)
    await click(r.container.querySelector('[data-row-trailing]')!)
    expect(onOpen).toHaveBeenCalledTimes(2)
    await r.unmount()
  })

  it('the title keeps its own click: the open button passes its event on', async () => {
    const { r, onOpen } = await mount()
    await click(r.container.querySelector('[data-row-open]')!)
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onOpen.mock.calls[0][0]).toBeDefined()
    await r.unmount()
  })

  it('the checkbox completes and the chevron folds; neither opens the task', async () => {
    const { r, onOpen, onToggle, onToggleCollapse } = await mount()
    await click(r.container.querySelector('button[aria-label^="Complete "]')!)
    await click(r.container.querySelector('button[aria-label="Collapse subtasks"]')!)
    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(onToggleCollapse).toHaveBeenCalledTimes(1)
    expect(onOpen).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('Shift or Ctrl/⌘ on the empty area ticks the row instead of opening it', async () => {
    const { r, onOpen, onTick } = await mount()
    const li = r.container.querySelector('[data-task-id]')!
    await click(li, { shiftKey: true })
    await click(li, { metaKey: true })
    expect(onTick.mock.calls).toEqual([[true], [false]])
    expect(onOpen).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('a row being edited inline has no empty-area handler', async () => {
    const { r, onOpen } = await mount({ inline: <input aria-label="Title" /> })
    await click(r.container.querySelector('[data-task-id]')!)
    expect(onOpen).not.toHaveBeenCalled()
    await r.unmount()
  })
})

// The title takes the row's width (OpenSpec change task-list-width, GitHub issue 650):
// two lines, then an ellipsis, with the whole title in a tip only while it is cut, and
// no room kept for the revealed actions, which float over the row's end.
describe('title width (task-list-width)', () => {
  const long = 'Start organizing and listing Facebook items for sale before the move, starting with the furniture in the garage'
  const mountRow = () => render(<ul><TaskRow task={task({ title: long })} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onMore={() => {}} /></ul>)

  it('wraps to two lines and keeps no room for the actions', async () => {
    const r = await mountRow()
    const title = r.container.querySelector<HTMLElement>('[data-row-title]')!
    expect(title.className).toContain('line-clamp-2')
    expect(title.className).not.toContain('truncate')
    const trailing = r.container.querySelector<HTMLElement>('[data-row-trailing]')
    if (trailing) expect(trailing.className).not.toMatch(/min-w-(36|8)\b/)
    expect(r.container.querySelector('[data-row-actions]')).not.toBeNull()
    await r.unmount()
  })

  it('names the whole title in a tip only while it is cut', async () => {
    const fits = await mountRow()
    expect(fits.container.querySelector('[data-row-title]')!.hasAttribute('data-tip')).toBe(false)
    await fits.unmount()
    const proto = HTMLElement.prototype
    const sh = Object.getOwnPropertyDescriptor(proto, 'scrollHeight')
    const ch = Object.getOwnPropertyDescriptor(proto, 'clientHeight')
    const titleOr = (el: HTMLElement, cut: number) => el.hasAttribute('data-row-title') ? cut : 0
    Object.defineProperty(proto, 'scrollHeight', { configurable: true, get() { return titleOr(this as HTMLElement, 60) } })
    Object.defineProperty(proto, 'clientHeight', { configurable: true, get() { return titleOr(this as HTMLElement, 40) } })
    try {
      const cut = await mountRow()
      await waitFor(() => cut.container.querySelector('[data-row-title]')!.getAttribute('data-tip') === long, 'the tip on the cut title')
      await cut.unmount()
    } finally {
      const own = proto as unknown as Record<string, unknown>
      if (sh) Object.defineProperty(proto, 'scrollHeight', sh); else delete own.scrollHeight
      if (ch) Object.defineProperty(proto, 'clientHeight', ch); else delete own.clientHeight
    }
  })

  it('a Chinese title with no spaces still ends in an ellipsis and tips the whole title while cut', async () => {
    const chinese = '整理车库里的家具并列出待售的物品从最大的柜子开始'
    const r = await render(<ul><TaskRow task={task({ title: chinese })} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onMore={() => {}} /></ul>)
    const title = r.container.querySelector<HTMLElement>('[data-row-title]')!
    expect(title.className).toContain('line-clamp-2')
    expect(title.textContent).toBe(chinese)
    expect(title.hasAttribute('data-tip')).toBe(false)
    await r.unmount()
    const proto = HTMLElement.prototype
    const sh = Object.getOwnPropertyDescriptor(proto, 'scrollHeight')
    const ch = Object.getOwnPropertyDescriptor(proto, 'clientHeight')
    const titleOr = (el: HTMLElement, cut: number) => el.hasAttribute('data-row-title') ? cut : 0
    Object.defineProperty(proto, 'scrollHeight', { configurable: true, get() { return titleOr(this as HTMLElement, 60) } })
    Object.defineProperty(proto, 'clientHeight', { configurable: true, get() { return titleOr(this as HTMLElement, 40) } })
    try {
      const cut = await render(<ul><TaskRow task={task({ title: chinese })} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onMore={() => {}} /></ul>)
      await waitFor(() => cut.container.querySelector('[data-row-title]')!.getAttribute('data-tip') === chinese, 'the tip on the cut Chinese title')
      await cut.unmount()
    } finally {
      const own = proto as unknown as Record<string, unknown>
      if (sh) Object.defineProperty(proto, 'scrollHeight', sh); else delete own.scrollHeight
      if (ch) Object.defineProperty(proto, 'clientHeight', ch); else delete own.clientHeight
    }
  })
})

describe('vertical alignment with the completion circle (issue 2684)', () => {
  it('the completion circle and its sibling 20 px slots sit flush with the title line without top-margin offsets', async () => {
    const r = await render(
      <ul>
        <TaskRow
          task={task({ title: 'Pick paint colours', due: { date: '2026-11-04', time: '09:00' } })}
          selected={false}
          showProject={false}
          timeColumn
          hasChildren
          onToggleCollapse={() => {}}
          onToggle={() => {}}
          onOpen={() => {}}
          onExpand={() => {}}
          onGripDown={() => {}}
          onGripClick={() => {}}
          onTick={() => {}}
        />
      </ul>,
    )
    const slots = ['[data-leading-slot]', '[data-row-controls]', '[data-row-time]', '[data-row-trailing]', '[data-row-expand]', '[data-row-grip]']
    for (const sel of slots) {
      const el = r.container.querySelector<HTMLElement>(sel)!
      expect(el, sel).not.toBeNull()
      expect(el.className, sel).toContain('h-5')
      expect(el.className, sel).not.toMatch(/\bmt-(0\.5|px)\b/)
    }
    expect(r.container.querySelector('[data-row-title]')!.className).toContain('text-body')
    await r.unmount()
  })
})
