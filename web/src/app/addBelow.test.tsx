// @vitest-environment happy-dom
// "Add task below" and "Add subtask" in a task's row menu (OpenSpec change add-below,
// GitHub issue 1036): an inline line where the new tasks appear, each entry right after
// the previous one, Escape closing it; nothing for a completed task or outside a tree list.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { compareByPosition } from '../lib/ordering'
import type { Task, User } from '../lib/types'
import { key, render, type, waitFor } from '../ui/test-utils'
import { addItems, nestItems, type ListReorder } from './bulk/BulkActions'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'
import { belowLine } from './task-list/belowLine'
import SiblingInput from './task-list/SiblingInput'
import SubtaskInput from './task-list/SubtaskInput'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', createdAt: 0 } as User

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 21, 10, 0))
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

const row = (id: string) => document.querySelector<HTMLElement>(`[data-task-id="${id}"]`)
const menuItem = (id: string) => document.querySelector<HTMLElement>(`[data-action="${id}"]`)
const line = () => document.querySelector<HTMLTextAreaElement>('[data-add-line] textarea')
/** The task row drawn before the line (the hidden "Add a subtask" lines of the subtree it closes are skipped). */
const rowBefore = (el: Element) => {
  let at = el.closest('li')!.previousElementSibling
  while (at && !at.hasAttribute('data-task-id')) at = at.previousElementSibling
  return at
}
const titles = async (parent: string | null) => (await db.tasks.toArray()).filter((t) => (t.parent_id ?? null) === parent && !t.deleted_at).sort(compareByPosition).map((t) => t.title)

/** The issue's outline: A with B and B's C, then E. */
async function outline() {
  const project = await createProject({ name: 'Doghouse' })
  const a = await createTask({ title: 'A', project_id: project })
  const b = await createTask({ title: 'B', project_id: project, parent_id: a })
  const c = await createTask({ title: 'C', project_id: project, parent_id: b })
  const e = await createTask({ title: 'E', project_id: project })
  return { project, a, b, c, e }
}

async function openMenuItem(id: string, action: string) {
  await waitFor(() => {
    const el = row(id)
    if (el) act(() => { el.dispatchEvent(new MouseEvent('contextmenu', { clientX: 20, clientY: 20, bubbles: true, cancelable: true })) })
    return !!menuItem(action)
  }, `the ${action} item`)
  await act(async () => { menuItem(action)!.click() })
}

async function typeLine(title: string) {
  await waitFor(() => !!line() && document.activeElement === line(), 'the focused add line')
  const input = line()!
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
    set.call(input, title)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => { input.form!.requestSubmit() })
}

describe('add below (issue 1036)', () => {
  it('Add task below on A: the line follows A’s subtasks, and each task lands after the last one', async () => {
    const t = await outline()
    navigate({ view: 'project', id: t.project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!row(t.c), 'the outline')
    await openMenuItem(t.a, 'add-below')
    // Drawn after C, the last row of A's subtree, at A's level.
    await waitFor(() => !!line(), 'the line')
    expect(rowBefore(line()!)?.getAttribute('data-task-id')).toBe(t.c)
    await typeLine('Prepare')
    await waitFor(async () => (await titles(null)).join() === 'A,Prepare,E', 'Prepare after A')
    // The line is drawn again under the new task: typing into the one it replaces is lost.
    await waitFor(() => line()?.closest('li')?.previousElementSibling?.textContent?.includes('Prepare') ?? false, 'the line under Prepare')
    await typeLine('Buy paint')
    await waitFor(async () => (await titles(null)).join() === 'A,Prepare,Buy paint,E', 'Buy paint after Prepare')
    // The line moved down with them and keeps the focus.
    await waitFor(() => line()?.closest('li')?.previousElementSibling?.textContent?.includes('Buy paint') ?? false, 'the line under Buy paint')
    act(() => { line()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    await waitFor(() => !line(), 'the line closed')
    await r.unmount()
  })

  // Issue 1551: iOS keeps the keyboard's lower case when a new field takes the focus from
  // code after the Enter, so the line is one field that moves down, never a new one.
  it('the line stays the same field as it moves down, keeping the focus', async () => {
    const t = await outline()
    navigate({ view: 'project', id: t.project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!row(t.c), 'the outline')
    await openMenuItem(t.e, 'add-below')
    await waitFor(() => !!line() && document.activeElement === line(), 'the focused line')
    const field = line()
    await typeLine('Paint')
    await waitFor(() => line()?.closest('li')?.previousElementSibling?.textContent?.includes('Paint') ?? false, 'the line under Paint')
    expect(line()).toBe(field)
    expect(document.activeElement).toBe(field)
    await typeLine('Varnish')
    await waitFor(() => line()?.closest('li')?.previousElementSibling?.textContent?.includes('Varnish') ?? false, 'the line under Varnish')
    expect(line()).toBe(field)
    await r.unmount()
  })

  // Issue 3200: the browser's scroll on focus sent a long list to its bottom after each entry.
  it('focuses the line without the browser\'s scroll on focus, after each entry too', async () => {
    const t = await outline()
    navigate({ view: 'project', id: t.project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!row(t.c), 'the outline')
    const real = HTMLElement.prototype.focus
    const calls: { el: HTMLElement; options?: FocusOptions; stack?: string }[] = []
    HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) { calls.push({ el: this, options, stack: new Error().stack }); real.call(this, options) }
    try {
      await openMenuItem(t.e, 'add-below')
      await typeLine('Paint')
      await waitFor(() => line()?.closest('li')?.previousElementSibling?.textContent?.includes('Paint') ?? false, 'the line under Paint')
      // Ours, on opening and after the entry; React's own focus restore after moving the field is left alone.
      const ours = calls.filter((c) => c.el === line() && !c.stack?.split('\n')[2]?.includes('node_modules'))
      expect(ours.length).toBeGreaterThanOrEqual(2)
      expect(ours.every((c) => c.options?.preventScroll === true)).toBe(true)
    } finally {
      HTMLElement.prototype.focus = real
      await r.unmount()
    }
  })

  it('a long title wraps in the line and Enter adds it whole, a line break as a space (issue 1549)', async () => {
    const t = await outline()
    navigate({ view: 'project', id: t.project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!row(t.c), 'the outline')
    await openMenuItem(t.e, 'add-below')
    await waitFor(() => !!line() && document.activeElement === line(), 'the focused add line')
    const field = line()!
    expect(field.getAttribute('rows')).toBe('1')
    expect(field.parentElement!.querySelector('[data-line-field-copy]')).not.toBeNull()
    await type(field, 'Ask the hotel whether the late check-in\nfor the whole group still works')
    expect(field.value).toBe('Ask the hotel whether the late check-in for the whole group still works')
    await key(field, 'Enter')
    await waitFor(async () => (await titles(null)).join() === 'A,E,Ask the hotel whether the late check-in for the whole group still works', 'the task after E')
    await r.unmount()
  })

  it('Add task below on a subtask adds siblings in its parent', async () => {
    const t = await outline()
    navigate({ view: 'project', id: t.project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!row(t.c), 'the outline')
    await openMenuItem(t.b, 'add-below')
    await typeLine('Buy supplies')
    await waitFor(async () => (await titles(t.a)).join() === 'B,Buy supplies', 'a second subtask of A')
    await r.unmount()
  })

  it('Add subtask opens the subtask line under the row', async () => {
    const t = await outline()
    navigate({ view: 'project', id: t.project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!row(t.c), 'the outline')
    await openMenuItem(t.c, 'add-subtask')
    await typeLine('Pick a colour')
    await waitFor(async () => (await titles(t.c)).join() === 'Pick a colour', 'a subtask of C')
    await r.unmount()
  })
})

describe('the items', () => {
  const edges = { first: false, last: false }
  const add = { below: vi.fn(), under: vi.fn() }
  it('are offered for a task that can move in a tree list only', () => {
    const r: ListReorder = { move: vi.fn(), edges: async () => edges, add }
    expect(addItems('a', r, edges).map((i) => i.id)).toEqual(['add-below', 'add-subtask'])
    // A completed task or a viewer's (no edges), a list without a tree (no add), no task.
    expect(addItems('a', r, null)).toEqual([])
    expect(addItems('a', { ...r, add: undefined }, edges)).toEqual([])
    expect(addItems(undefined, r, edges)).toEqual([])
  })

  it('offer Make subtask and Move out where Tab and Shift+Tab would act (native-list-move, #3373)', () => {
    const into = vi.fn(), out = vi.fn()
    const nest = { of: (id: string) => ({ under: id === 'b' ? { id: 'a', title: 'Plan the trip' } : null, parent: id === 'c' ? { id: 'b', title: 'Book' } : null }), into, out }
    const r: ListReorder = { move: vi.fn(), edges: async () => edges, nest }
    const items = nestItems('b', r, edges)
    expect(items.map((i) => i.id)).toEqual(['indent'])
    expect(items[0].kind === 'action' && items[0].label).toBe('Make subtask of “Plan the trip”')
    if (items[0].kind === 'action') void items[0].onSelect?.()
    expect(into).toHaveBeenCalledWith('b', 'a')
    expect(nestItems('c', r, edges).map((i) => i.id)).toEqual(['outdent'])
    // A task that cannot move, or a list that is no tree: nothing.
    expect(nestItems('b', r, null)).toEqual([])
    expect(nestItems('b', { ...r, nest: undefined }, edges)).toEqual([])
  })

  it('the line sits after the last added task and its subtasks', () => {
    const rows = ['a', 'b', 'c', 'e'].map((id, i) => ({ task: { id } as Task, depth: [0, 1, 2, 0][i], parent: null, hasChildren: false, collapsed: false, breadcrumb: null }))
    expect(belowLine(rows, { anchor: 'a', last: 'a' })?.at).toBe('c')
    expect(belowLine(rows, { anchor: 'b', last: 'b' })?.at).toBe('c')
    expect(belowLine(rows, { anchor: 'a', last: 'e' })?.at).toBe('e')
    // The new task is not listed yet.
    expect(belowLine(rows, { anchor: 'a', last: 'x' })?.at).toBeNull()
    expect(belowLine(rows, null)).toBeNull()
  })
})

// GitHub issue 1980: the lines are laid out like a row edited in place.
describe('the line\'s layout', () => {
  const parent = { id: 'p1', title: 'Plan the trip' } as Task

  it('an empty line\'s hidden copy holds the placeholder, two lines at most; typed text, five', async () => {
    const r = await render(<SubtaskInput parent={parent} depth={1} onClose={() => {}} />)
    const field = document.querySelector<HTMLTextAreaElement>('[data-add-line] textarea')!
    const copy = document.querySelector<HTMLElement>('[data-add-line] [data-line-field-copy]')!
    expect(copy.textContent).toBe(`${field.placeholder}​`)
    expect(copy.className).toContain('line-clamp-2')
    await type(field, 'Book the train')
    expect(copy.textContent).toBe('Book the train​')
    expect(copy.className).toContain('line-clamp-5')
    await r.unmount()
  })

  it('reserves the time column only in a list that has one, for both lines, with the row\'s padding', async () => {
    for (const timeColumn of [false, true]) {
      const r = await render(<>
        <SubtaskInput parent={parent} depth={1} timeColumn={timeColumn} onClose={() => {}} />
        <SiblingInput anchor={parent} after={parent.id} depth={0} timeColumn={timeColumn} onAdded={() => {}} onClose={() => {}} />
      </>)
      const lines = [...document.querySelectorAll('[data-add-line]')]
      expect(lines).toHaveLength(2)
      for (const line of lines) {
        expect(line.querySelectorAll('[data-row-time]')).toHaveLength(timeColumn ? 1 : 0)
        expect(line.classList.contains('row-pad')).toBe(true)
      }
      await r.unmount()
    }
  })
})

// OpenSpec change subtask-line-tokens: both lines read the line as quick add does.
describe('the lines read tokens', () => {
  it('a subtask line sets the date and a new label; the parent\'s project stays', async () => {
    const { project, a } = await outline()
    const parent = (await db.tasks.get(a))!
    const r = await render(<SubtaskInput parent={parent} depth={1} onClose={() => {}} />)
    const field = line()!
    await type(field, 'Buy tape tomorrow @errands')
    await waitFor(() => document.querySelectorAll('[data-add-line] [data-line-chips] [data-chip]').length === 2)
    await key(field, 'Enter')
    await waitFor(async () => (await titles(a)).includes('Buy tape'))
    const sub = (await db.tasks.toArray()).find((t) => t.title === 'Buy tape')!
    expect(sub.project_id).toBe(project)
    expect(sub.due?.date).toBe('2026-10-22')
    const labels = await db.labels.toArray()
    expect(sub.labels).toEqual([labels.find((l) => l.name === 'errands')!.id])
    await r.unmount()
  })

  it('"Add task below" sets the priority and date, in the anchor\'s place; a #name gets a note and stays in the title', async () => {
    const { a, e } = await outline()
    const anchor = (await db.tasks.get(a))!
    const r = await render(<SiblingInput anchor={anchor} after={a} depth={0} onAdded={() => {}} onClose={() => {}} />)
    const field = line()!
    await type(field, 'Paint walls saturday p2 #Garden')
    await waitFor(() => document.querySelector('[data-add-line] [data-project-fixed]')?.textContent === 'Stays in the project of the task above', 'the note on #Garden')
    await key(field, 'Enter')
    await waitFor(async () => (await titles(null)).join() === 'A,Paint walls #Garden,E', 'placed after A')
    const added = (await db.tasks.toArray()).find((t) => t.title === 'Paint walls #Garden')!
    expect(added.priority).toBe(2)
    expect(added.due?.date).toBe('2026-10-24')
    expect(added.project_id).toBe((await db.tasks.get(e))!.project_id)
    await r.unmount()
  })
})
