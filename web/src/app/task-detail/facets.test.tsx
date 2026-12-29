// @vitest-environment happy-dom
// The facet lines and their popover editors (OpenSpec change task-panel-facets,
// web-app "Task panel facets", "Facet editors are popovers", "When popover shows one
// segment", "Add menu grouped by facet", "Facet keyboard operation"), and the toggle
// of task-panel-polish ("Popover triggers toggle").
import 'fake-indexeddb/auto'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { undoBatch } from '../../lib/undo'
import { createProject, createTask, updateTask } from '../../lib/ops'
import { addLabel, createLabel } from '../../lib/labels'
import { logTime } from '../../lib/timeEntries'
import { onTaskDialog } from './taskDialogs'
import { click, flush, key, render, type, visibleText } from '../../ui/test-utils'
import type { Label, Project, Task } from '../../lib/types'
import { TaskFacts } from './TaskFacts'
import { ME, open, setupTaskDetailTests, waitFor } from './taskDetail.testkit'

// Features switched off for one test (workspace-feature-switches): the rest read the real switch.
const off = vi.hoisted(() => new Set<string>())
vi.mock('../../lib/features', async (orig) => {
  const m = await orig<typeof import('../../lib/features')>()
  return { ...m, useFeature: (id: Parameters<typeof m.useFeature>[0]) => (off.has(id) ? false : m.useFeature(id)) }
})

setupTaskDetailTests()

/** What the user sees as properties: the facet lines plus the Add control. */
const visibleItems = (root: ParentNode) => root.querySelectorAll('[data-facets] [data-facet], [data-facets] button[aria-label="Add a property"]').length
const lineText = (root: ParentNode, facet: string) => { const el = root.querySelector(`[data-facet="${facet}"]`); return el ? visibleText(el).replace(/\s+/g, ' ').trim() : '' }

describe('facet lines', () => {
  it('an empty task reads Where, When "Not scheduled" and How a faint "Priority", with Add: at most seven items', async () => {
    const id = await createTask({ title: 'Blank' })
    const { container, unmount } = await open(id)
    expect(lineText(container, 'where')).toContain('Inbox')
    expect(lineText(container, 'when')).toContain('Not scheduled')
    expect(lineText(container, 'how')).toContain('Priority')
    expect(container.querySelector('[data-facet="who"]')).toBeNull()
    const items = visibleItems(container)
    expect(items).toBe(4)
    expect(items).toBeLessThanOrEqual(7)
    expect(container.querySelector('section[aria-label="Properties"] input')).toBeNull()
    await unmount()
  })

  it('Where reads project then section', async () => {
    const p = await createProject({ name: 'Home' })
    const { createSection } = await import('../../lib/sections')
    const { sectionMoveUndoable } = await import('../../lib/undoActions')
    const doing = await createSection(p, 'Doing')
    const id = await createTask({ title: 'Paint', project_id: p })
    await sectionMoveUndoable(id, doing, '')
    const { container, row, unmount } = await open(id)
    await waitFor(() => !!row('section'))
    const where = container.querySelector('[data-facet="where"]')!
    expect(where.contains(row('project'))).toBe(true)
    expect(where.contains(row('section'))).toBe(true)
    expect(lineText(container, 'where')).toMatch(/Home\s*Doing/)
    expect(container.querySelectorAll('[data-facet="where"] svg').length).toBe(2)
    await unmount()
  })

  it('the due carries its zone as a suffix only when fixed; no zone control at rest', async () => {
    const floating = await createTask({ title: 'Brush head', due: { date: '2026-11-07', time: '09:00' } })
    let view = await open(floating)
    expect(view.container.querySelectorAll('[data-facets] button[aria-label^="Time zone"]').length).toBe(0)
    expect(lineText(view.container, 'when')).not.toContain('New York')
    await view.unmount()
    const fixed = await createTask({ title: 'Call', due: { date: '2026-11-07', time: '09:00', tz: 'America/New_York' } })
    view = await open(fixed)
    expect(lineText(view.container, 'when')).toContain('New York')
    await view.unmount()
  })
})

// When a completed task was completed (OpenSpec change completed-at-edit).
describe('completion time', () => {
  it('a completed task reads when it was completed; the part opens Day and Time, and a change is written', async () => {
    const at = new Date(2026, 9, 12, 14, 5).getTime()
    const id = await createTask({ title: 'Pay the rent' })
    await db.tasks.update(id, { completed_at: at })
    const { container, row, unmount } = await open(id)
    await waitFor(() => !!row('completed'))
    expect(lineText(container, 'when')).toMatch(/completed .*14:05/)
    await click(row('completed'))
    // The editor loads on first use.
    await waitFor(() => !!document.querySelector('[data-facet-editor] [data-completed-day]'), 'the Completed editor')
    const day = document.querySelector<HTMLInputElement>('[data-facet-editor] [data-completed-day]')!
    expect(day.value).toBe('2026-10-12')
    await type(day, '2026-10-10')
    await key(day, 'Enter')
    await waitFor(async () => (await db.tasks.get(id))?.completed_at === new Date(2026, 9, 10, 14, 5).getTime(), 'the new completion')
    expect(document.querySelector('[data-facet-editor]')).toBeNull()
    await unmount()
  })

  it('an open task has no completion part', async () => {
    const id = await createTask({ title: 'Open' })
    const { row, unmount } = await open(id)
    expect(row('completed')).toBeNull()
    await unmount()
  })
})

// Labels and tracked time (OpenSpec change task-panel-timeline, design D5).
describe('labels and tracked time', () => {
  const at = (h: number, m: number) => new Date(2026, 9, 14, h, m).getTime()

  it('Labels on their own line: after How, the chip alone, only with a label', async () => {
    const id = await createTask({ title: 'Deck', priority: 2 })
    let view = await open(id)
    expect(view.container.querySelector('[data-facet="labels"]')).toBeNull()
    await view.unmount()
    await addLabel(id, await createLabel({ name: 'finance' }))
    view = await open(id)
    await waitFor(() => !!view.container.querySelector('[data-facet="labels"]'), 'the Labels line')
    const lines = [...view.container.querySelectorAll('[data-facets] [data-facet]')].map((l) => l.getAttribute('data-facet'))
    expect(lines.indexOf('labels')).toBe(lines.indexOf('how') + 1)
    expect(lineText(view.container, 'labels')).toBe('finance')
    expect(lineText(view.container, 'how')).not.toContain('finance')
    expect(view.container.querySelector('[data-facet="labels"] [data-part="labels"]')?.getAttribute('aria-haspopup')).toBe('dialog')
    await view.unmount()
  })

  it('Tracked time on the How line: "P2 · 2h · 35m tracked", and it opens Time entries', async () => {
    const id = await createTask({ title: 'Report', priority: 2, estimate_minutes: 120 })
    await logTime(id, at(9, 0), at(9, 35))
    const { container, valueButton, unmount } = await open(id)
    await waitFor(() => lineText(container, 'how').includes('tracked'), 'the tracked part')
    expect(lineText(container, 'how')).toMatch(/P2\s*·\s*2h\s*·\s*35m tracked/)
    const asked: string[] = []
    const stop = onTaskDialog((task, dialog) => asked.push(`${task}:${dialog}`))
    await click(valueButton('tracked'))
    stop()
    expect(asked).toEqual([`${id}:time`])
    expect(document.querySelector('[data-facet-editor]')).toBeNull()
    await unmount()
  })

  it('Tracked time over the estimate: the tracked part turns to the danger tone, equal stays default (#3010)', async () => {
    const id = await createTask({ title: 'Report', estimate_minutes: 5 })
    await logTime(id, at(9, 0), at(9, 22))
    const { container, valueButton, unmount } = await open(id)
    await waitFor(() => lineText(container, 'how').includes('22m tracked'), 'the tracked part')
    expect(valueButton('tracked').className).toContain('text-danger')
    await act(async () => { await updateTask(id, { estimate_minutes: 22 }) })
    await waitFor(() => !valueButton('tracked').className.includes('text-danger'), 'the default tone at equality')
    await unmount()
  })

  it('Time tracking off: no tracked part', async () => {
    const id = await createTask({ title: 'Report', priority: 2 })
    await logTime(id, at(9, 0), at(9, 35))
    off.add('time-tracking')
    try {
      const { container, row, unmount } = await open(id)
      expect(lineText(container, 'how')).toContain('P2')
      expect(row('tracked')).toBeNull()
      await unmount()
    } finally { off.delete('time-tracking') }
  })
})

// Version history and Time entries from the task (task-panel-timeline D4).
describe('the task dialogs', () => {
  const at = (h: number, m: number) => new Date(2026, 9, 14, h, m).getTime()
  const menuItem = async (container: HTMLElement, label: string) => {
    await click(container.querySelector('button[aria-label="Task actions"]')!)
    await waitFor(() => document.querySelectorAll('[role="menu"] [role="menuitem"]').length > 0, 'the menu')
    return [...document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')].find((i) => i.textContent?.includes(label)) ?? null
  }

  it('Time entries without tracked time: 45m from the menu, and How reads "45m tracked"', async () => {
    const id = await createTask({ title: 'Report' })
    const { container, unmount } = await open(id)
    expect(lineText(container, 'how')).not.toContain('tracked')
    await click((await menuItem(container, 'Time entries'))!)
    const dialog = () => document.querySelector<HTMLElement>('[data-task-dialog="time"]')
    await waitFor(() => !!dialog()?.querySelector('[data-time-add-open]'), 'Time entries')
    await click(dialog()!.querySelector<HTMLElement>('[data-time-add-open]')!)
    await type(dialog()!.querySelector<HTMLInputElement>('[data-time-duration]')!, '45m')
    await click([...dialog()!.querySelectorAll('button')].find((b) => b.textContent === 'Save')!)
    await waitFor(() => lineText(container, 'how').includes('45m tracked'), 'the How line')
    await unmount()
  })

  it('Version history from the menu, for a viewer too; Escape closes it with focus back on the menu button', async () => {
    const id = await createTask({ title: 'Report' })
    const { container, unmount } = await open(id, { readOnly: true })
    await click((await menuItem(container, 'Version history'))!)
    await waitFor(() => !!document.querySelector('[data-task-dialog="history"]'), 'Version history')
    await key(document.activeElement!, 'Escape')
    await waitFor(() => !document.querySelector('[data-task-dialog="history"]'), 'closed')
    await waitFor(() => document.activeElement === container.querySelector('button[aria-label="Task actions"]'), 'focus on the menu button')
    await unmount()
  })

  it('Time tracking off: no Time entries in the menu', async () => {
    off.add('time-tracking')
    try {
      const id = await createTask({ title: 'Report' })
      const { container, unmount } = await open(id)
      expect(await menuItem(container, 'Version history')).not.toBeNull()
      expect([...document.querySelectorAll('[role="menu"] [role="menuitem"]')].some((i) => i.textContent?.includes('Time entries'))).toBe(false)
      await key(document.activeElement!, 'Escape')
      await unmount()
    } finally { off.delete('time-tracking') }
  })

  it('Escape: Time entries opened from "35m tracked" closes with focus back on it', async () => {
    const id = await createTask({ title: 'Report' })
    await logTime(id, at(9, 0), at(9, 35))
    const { container, valueButton, unmount } = await open(id)
    await waitFor(() => !!valueButton('tracked'), 'the tracked part')
    const part = valueButton('tracked')
    part.focus()
    await click(part)
    await waitFor(() => !!document.querySelector('[data-task-dialog="time"]'), 'Time entries')
    await key(document.activeElement!, 'Escape')
    await waitFor(() => !document.querySelector('[data-task-dialog="time"]'), 'closed')
    await waitFor(() => document.activeElement === container.querySelector('[data-part="tracked"]'), 'focus on the tracked part')
    await unmount()
  })
})

describe('popover editors', () => {
  it('Enter on Do on opens the When popover with focus inside; Escape closes it with focus back on the part', async () => {
    const id = await createTask({ title: 'Plan', due: { date: '2026-10-15' } })
    const { valueButton, editor, unmount } = await open(id)
    const part = valueButton('due')
    expect(part.getAttribute('aria-expanded')).toBe('false')
    part.focus()
    await click(part) // Enter on a native button activates it
    await waitFor(() => part.getAttribute('aria-expanded') === 'true' && !!editor(), 'the popover')
    expect(part.getAttribute('aria-expanded')).toBe('true')
    expect(editor()).toBeTruthy()
    expect(editor()!.querySelector('[data-when-shown="due"]')).toBeTruthy()
    await waitFor(() => !!editor()!.contains(document.activeElement), 'focus in the popover')
    await key(document.activeElement!, 'Escape')
    await waitFor(() => !editor(), 'the popover closed')
    expect(editor()).toBeNull()
    expect(document.activeElement).toBe(valueButton('due'))
    await unmount()
  })

  it('activating the open part again closes it, every time (no flicker)', async () => {
    const id = await createTask({ title: 'Plan', due: { date: '2026-10-15' } })
    const { valueButton, editor, unmount } = await open(id)
    for (let i = 1; i <= 6; i++) {
      await click(valueButton('due'))
      await waitFor(() => !!editor() === (i % 2 === 1), `the popover after click ${i}`)
      expect(!!editor(), `after click ${i}`).toBe(i % 2 === 1)
    }
    await unmount()
  })

  it('the When popover shows one segment; the deadline part opens on Deadline and segments switch', async () => {
    const id = await createTask({ title: 'Report', due: { date: '2026-10-15' }, deadline: '2026-10-20' })
    const { valueButton, editor, unmount } = await open(id)
    await click(valueButton('deadline'))
    await waitFor(() => !!editor()?.querySelector('[data-when-segment]'), 'the When popover')
    expect(editor()!.querySelectorAll('[data-when-segment]').length).toBe(1)
    expect(editor()!.querySelector('[data-when-segment="deadline"]')).toBeTruthy()
    await click(editor()!.querySelector('[data-when-tab="repeat"]')!)
    await waitFor(() => !!editor()!.querySelector('[data-when-segment="repeat"]'), 'the Repeat segment')
    expect(editor()!.querySelector('[data-when-segment="repeat"]')).toBeTruthy()
    expect(editor()!.querySelector('[data-when-segment="deadline"]')).toBeNull()
    await unmount()
  })

  it('Clear in the footer removes the value and closes; no clear button sits on any line', async () => {
    const id = await createTask({ title: 'Report', deadline: '2026-10-20' })
    const { container, valueButton, editor, unmount } = await open(id)
    expect(container.querySelectorAll('[data-facets] button[aria-label^="Clear"]').length).toBe(0)
    await click(valueButton('deadline'))
    await waitFor(() => !!editor()?.querySelector('[data-facet-clear]'), 'the deadline editor')
    await click(editor()!.querySelector('[data-facet-clear]')!)
    await waitFor(async () => (await db.tasks.get(id))!.deadline === null, 'the deadline cleared')
    await waitFor(() => !editor(), 'the editor closed')
    await waitFor(() => !lineText(container, 'when').includes('deadline'))
    await unmount()
  })
})

describe('Add menu', () => {
  it('lists what is not set under Where, When, How and Who, with shortcuts, then the attach entries', async () => {
    const id = await createTask({ title: 'Report', deadline: '2026-10-20' })
    const { valueButton, addItems, unmount } = await open(id)
    const items = await addItems()
    const labels = items.map((i) => i.textContent ?? '')
    expect(labels.some((l) => l.includes('Deadline'))).toBe(false)
    expect(labels.some((l) => l.includes('Estimate') && l.includes('e'))).toBe(true)
    expect(labels.some((l) => l.includes('Blocked by'))).toBe(true)
    expect(labels.some((l) => l.includes('Choose files'))).toBe(true)
    const groups = [...document.querySelectorAll('[role="menu"] [role="group"]')].map((g) => g.querySelector('[id]')?.textContent)
    expect(groups).toEqual(expect.arrayContaining(['When', 'How', 'Who']))
    expect(labels.some((l) => l.includes('Origin'))).toBe(false)
    await key(document.activeElement!, 'Escape')
    await waitFor(() => !document.querySelector('[role="menu"]'), 'the menu closed')
    expect(valueButton('deadline').textContent).toContain('deadline')
    await unmount()
  })

  it('Add then Estimate shows the part with its editor focused; Escape without a value removes it and focuses Add', async () => {
    const id = await createTask({ title: 'Blank' })
    const { row, add, addButton, editor, unmount } = await open(id)
    expect(row('estimate')).toBeNull()
    await add('Estimate')
    expect(row('estimate')).toBeTruthy()
    await waitFor(() => !!editor()?.contains(document.activeElement), 'focus in the estimate editor')
    await key(document.activeElement!, 'Escape')
    await waitFor(() => row('estimate') === null && document.activeElement === addButton(), 'the chip gone, focus on Add')
    expect(row('estimate')).toBeNull()
    expect(document.activeElement).toBe(addButton())
    await unmount()
  })

  it('Add then Estimate with a value reads "Priority · 45m" on How, and Clear removes it', async () => {
    const id = await createTask({ title: 'Blank' })
    const { container, row, add, editor, valueButton, unmount } = await open(id)
    await add('Estimate')
    const input = editor()!.querySelector('input') as HTMLInputElement
    await type(input, '45m')
    await key(input, 'Enter')
    await waitFor(async () => (await db.tasks.get(id))!.estimate_minutes === 45, 'the estimate saved')
    await key(editor()!, 'Escape')
    await waitFor(() => !editor() && !!row('estimate')?.textContent?.includes('45m'), 'the editor closed on the saved value')
    expect(lineText(container, 'how')).toMatch(/Priority\s*·\s*45m/)
    await click(valueButton('estimate'))
    await waitFor(() => !!editor()?.querySelector('[data-facet-clear]'), 'the estimate editor')
    await click(editor()!.querySelector('[data-facet-clear]')!)
    await waitFor(async () => (await db.tasks.get(id))!.estimate_minutes === null, 'the estimate cleared')
    await waitFor(() => !row('estimate'), 'the part removed')
    await unmount()
  })
})

// Task origins (OpenSpec change task-origin): a part of the Where line that opens its source.
describe('origin', () => {
  it('opens its URL in a new tab on Enter, shows its title as a tooltip, is never in Add, and Remove origin in the header menu clears it', async () => {
    const origin = { kind: 'url' as const, url: 'https://example.org/post', title: 'Interesting article' }
    const id = await createTask({ title: 'Read', description: 'https://example.org/post', origin })
    const opened = vi.spyOn(window, 'open').mockImplementation(() => null)
    const { container, row, valueButton, addItems, editor, unmount } = await open(id)
    expect(row('origin').textContent).toContain('example.org')
    const part = valueButton('origin')
    await act(async () => { part.focus() })
    expect(document.querySelector('[data-tooltip]')?.textContent).toBe('Interesting article')
    await click(part)
    expect(opened).toHaveBeenCalledWith('https://example.org/post', '_blank', expect.stringContaining('noopener'))
    expect(editor()).toBeNull()
    const items = await addItems()
    expect(items.some((i) => (i.textContent ?? '').includes('Origin'))).toBe(false)
    await key(document.activeElement!, 'Escape')
    await waitFor(() => !document.querySelector('[role="menu"]'), 'the menu closed')
    await click(container.querySelector('button[aria-label="Task actions"]')!)
    await waitFor(() => [...document.querySelectorAll('[role="menuitem"]')].some((m) => m.textContent?.includes('Remove origin')), 'the actions menu')
    await click([...document.querySelectorAll('[role="menuitem"]')].find((m) => m.textContent?.includes('Remove origin'))!)
    await waitFor(async () => (await db.tasks.get(id))!.origin === null, 'the origin cleared')
    await waitFor(() => !row('origin'), 'the part removed')
    expect((await db.tasks.get(id))!.description).toBe('https://example.org/post')
    // One step of undo history (undo-panel-extras): undo puts the origin back.
    await waitFor(async () => (await db.assistantUndo.count()) === 1, 'one step')
    await undoBatch((await db.assistantUndo.toArray())[0].id)
    expect((await db.tasks.get(id))!.origin).toEqual(origin)
    opened.mockRestore()
    await unmount()
  })

  it('a task without an origin shows no origin part and Add does not offer one', async () => {
    const id = await createTask({ title: 'Plain' })
    const { row, addItems, unmount } = await open(id)
    expect(row('origin')).toBeNull()
    const items = await addItems()
    expect(items.some((i) => (i.textContent ?? '').includes('Origin'))).toBe(false)
    await unmount()
  })

  // note-origin-opens (#4021): a note of this app opens in the app, like the row's note icon.
  it('a note origin opens its note in the app and opens no editor', async () => {
    const { createNote } = await import('../../lib/noteOps')
    const { navigate } = await import('../router')
    const noteId = await createNote({ title: 'Kitchen plan' })
    const id = await createTask({ title: 'Buy tiles', origin: { kind: 'note', id: noteId, title: 'Kitchen plan' } })
    navigate({ view: 'today' })
    const { row, valueButton, editor, unmount } = await open(id)
    expect(row('origin').textContent).toContain('Kitchen plan')
    const part = valueButton('origin')
    expect(part.disabled).toBe(false)
    await click(part)
    await waitFor(() => location.pathname === `/notes/${noteId}`, 'the note opened')
    expect(editor()).toBeNull()
    await unmount()
    // A note that is not on the device: the app stays where it was.
    const gone = await createTask({ title: 'Paint', origin: { kind: 'note', id: 'n-gone', title: 'Old plan' } })
    navigate({ view: 'today' })
    const second = await open(gone)
    await click(second.valueButton('origin'))
    await flush()
    expect(location.pathname).not.toContain('n-gone')
    await second.unmount()
  })

  // import-origin-quiet D1 (#3018): an import's origin without a link sits at the panel's foot.
  it('an import without a link leaves the Where line for the foot; one with a link stays', async () => {
    const id = await createTask({ title: 'Imported', origin: { kind: 'import', provider: 'todoist', id: 'a:1' } })
    const first = await open(id)
    expect(first.row('origin')).toBeNull()
    expect(first.container.querySelector('[data-origin-foot]')?.textContent).toBe('Imported from Todoist')
    await first.unmount()
    const linked = await createTask({ title: 'Card', origin: { kind: 'import', provider: 'trello', id: 'c', url: 'https://trello.com/c/AbCd1234' } })
    const second = await open(linked)
    expect(second.row('origin')).not.toBeNull()
    expect(second.container.querySelector('[data-origin-foot]')).toBeNull()
    await second.unmount()
  })
})

describe('blocked by', () => {
  it('Add then Blocked by lets the user create a new blocker task in the same project and assigns it', async () => {
    const p = await createProject({ name: 'Home' })
    const id = await createTask({ title: 'Hang shelves', project_id: p })
    const { container, row, add, editor, unmount } = await open(id)
    await add('Blocked by')
    await waitFor(() => !!editor()?.querySelector('input'), 'the blocked-by combobox')
    const input = editor()!.querySelector('input') as HTMLInputElement
    await type(input, 'Order brackets')
    await waitFor(() => [...editor()!.querySelectorAll('[role="option"]')].some((o) => o.textContent?.includes('Create') && o.textContent?.includes('Order brackets')), 'the create option')
    await key(input, 'Enter')
    await waitFor(async () => ((await db.tasks.get(id))?.blocked_by?.length ?? 0) === 1, 'the blocker assigned')
    const updated = (await db.tasks.get(id))!
    const blockerId = updated.blocked_by![0]
    const blocker = (await db.tasks.get(blockerId))!
    expect(blocker.title).toBe('Order brackets')
    expect(blocker.project_id).toBe(p)
    // Picker stays open (multiple) with the new blocker selected, and the Who line shows it.
    await waitFor(() => !!editor() && [...editor()!.querySelectorAll('[role="option"][aria-selected="true"]')].some((o) => o.textContent?.includes('Order brackets')), 'blocker selected in picker')
    expect(lineText(container, 'who')).toContain('waits for Order brackets')
    expect(row('blocked-by')).toBeTruthy()
    await unmount()
  })

  it('creates a new blocker in the Inbox when the blocked task has no project', async () => {
    const id = await createTask({ title: 'Call dentist' })
    const { add, editor, unmount } = await open(id)
    await add('Blocked by')
    await waitFor(() => !!editor()?.querySelector('input'), 'the blocked-by combobox')
    const input = editor()!.querySelector('input') as HTMLInputElement
    await type(input, 'Find phone number')
    await waitFor(() => [...editor()!.querySelectorAll('[role="option"]')].some((o) => o.textContent?.includes('Create') && o.textContent?.includes('Find phone number')), 'the create option')
    await key(input, 'Enter')
    await waitFor(async () => ((await db.tasks.get(id))?.blocked_by?.length ?? 0) === 1, 'the blocker assigned')
    const blockerId = (await db.tasks.get(id))!.blocked_by![0]
    const blocker = (await db.tasks.get(blockerId))!
    expect(blocker.title).toBe('Find phone number')
    expect(blocker.project_id).toBeNull()
    await unmount()
  })
})

// The task page's Estimate row carries the tracked time, `22m / 5m` (time-tracking "Tracked time over the estimate", #3010).
describe('tracked time in the task page\'s Estimate row', () => {
  const at = (h: number, m: number) => new Date(2026, 9, 14, h, m).getTime()
  const page = async (id: string) => {
    const task = (await db.tasks.get(id)) as Task
    const projects = (await db.projects.toArray()) as Project[]
    const r = await render(<TaskFacts task={task} userId={ME} readOnly={false} projects={projects} labelMap={new Map<string, Label>()} childCount={0} />)
    await flush()
    return r
  }
  const estimate = (root: ParentNode) => root.querySelector<HTMLElement>('[data-fact="estimate"] [data-part="estimate"]')!

  it('reads 22m / 5m with only 22m in the danger tone, and stays the estimate editor', async () => {
    const id = await createTask({ title: 'Report', estimate_minutes: 5 })
    await logTime(id, at(9, 0), at(9, 10))
    await logTime(id, at(10, 0), at(10, 12))
    const r = await page(id)
    await waitFor(() => visibleText(estimate(r.container)).includes('22m / 5m'), 'the pair')
    const red = estimate(r.container).querySelector('[data-over]')!
    expect(red.textContent).toBe('22m')
    expect(estimate(r.container).querySelectorAll('.text-danger')).toHaveLength(1)
    expect(estimate(r.container).getAttribute('aria-haspopup')).toBe('dialog')
    await r.unmount()
  })

  it('without tracked time the row keeps the plain estimate', async () => {
    const id = await createTask({ title: 'Report', estimate_minutes: 5 })
    const r = await page(id)
    expect(visibleText(estimate(r.container))).toContain('5m')
    expect(visibleText(estimate(r.container))).not.toContain('/')
    await r.unmount()
  })

  it('time tracking off: the plain estimate', async () => {
    const id = await createTask({ title: 'Report', estimate_minutes: 5 })
    await logTime(id, at(9, 0), at(9, 22))
    off.add('time-tracking')
    try {
      const r = await page(id)
      await flush()
      expect(visibleText(estimate(r.container))).not.toContain('22m')
      await r.unmount()
    } finally { off.delete('time-tracking') }
  })
})
