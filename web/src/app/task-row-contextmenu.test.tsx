// @vitest-environment happy-dom
// Right-click on a task row opens the actions menu at the pointer, and a touch hold
// does the same on a fine pointer (OpenSpec change task-row-context-menu): the row
// event, the guards that keep the browser's own menu where it belongs, the shared
// selection rule in list order, the anchor at the pointer, the focus return and the
// one phone rule for a long press.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { TOUCH_HOLD_MS } from '../lib/dnd'
import type { Task } from '../lib/types'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { ActionToasts } from './ActionToasts'
import { TaskListView } from './TaskListView'
import { TaskRow } from './TaskRow'
import { useBulkList } from './bulk/useBulkList'
import { rowMenuIds, useListBindings, type BindingContext } from './task-list/useListBindings'

beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = '' })
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})

/** A right-click at (x, y); returns the event so a test can read defaultPrevented. */
function rightClick(el: Element, x: number, y: number): MouseEvent {
  const e = new MouseEvent('contextmenu', { clientX: x, clientY: y, bubbles: true, cancelable: true })
  act(() => { el.dispatchEvent(e) })
  return e
}

/** Chrome on Android raises `contextmenu` on a long press, carrying the pointer type. */
function touchContextMenu(el: Element, x: number, y: number): MouseEvent {
  const e = new MouseEvent('contextmenu', { clientX: x, clientY: y, bubbles: true, cancelable: true })
  Object.defineProperty(e, 'pointerType', { value: 'touch' })
  act(() => { el.dispatchEvent(e) })
  return e
}

const menuItem = (label: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((m) => m.textContent?.includes(label)) ?? null

function escape() {
  act(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
}

/** Every query answered as a coarse pointer would (a phone): no `(pointer: fine)`. */
function coarsePointer() {
  const original = window.matchMedia
  window.matchMedia = ((q: string) => ({
    matches: q.includes('pointer: fine') ? false : q.includes('pointer: coarse'),
    media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  return () => { window.matchMedia = original }
}

const task = (over: Partial<Task>): Task => ({
  id: 't', title: 'Task', description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0,
  created_at: 0, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null, assignee_id: null, _clock: {}, ...over,
} as Task)

/** The right-click menu's trigger: the fixed-position anchor (the Selection bar has its own, unpositioned, ellipsis trigger). */
const menuButton = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLButtonElement>('button[aria-label^="Actions for"]')].find((b) => b.style.position === 'fixed') ?? null

/** Right-click until the menu appears (rows re-render on the first store ticks). */
async function rightClickUntilMenu(row: () => Element | null, container: HTMLElement, x: number, y: number): Promise<MouseEvent> {
  let e!: MouseEvent
  await waitFor(() => {
    const el = row()
    if (!el) return false
    e = rightClick(el, x, y)
    return !!menuButton(container)
  })
  // One more, on a settled row: this dispatch goes through the real handler.
  e = rightClick(row()!, x, y)
  expect(e.defaultPrevented).toBe(true)
  // The panel shows once the reads its items depend on have landed (issue 840).
  await waitFor(() => !!document.querySelector('[data-overlay-root]'), 'the menu panel')
  return e
}

describe('the row event', () => {
  it('fires on the row with the pointer position and suppresses the browser menu', async () => {
    const spy = vi.fn()
    const r = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onContextMenu={spy} /></ul>)
    const li = r.container.querySelector('li[data-task-id]')!
    const e = rightClick(li, 240, 130)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0][0]).toMatchObject({ clientX: 240, clientY: 130 })
    expect(e.type).toBe('contextmenu')
    // The suppression of the browser menu lives in the list handlers below
    // (useListBindings / useBulkList), not in the row, which only forwards.
    await r.unmount()
  })
})

describe('the browser keeps its own menu', () => {
  const tasks = [task({ id: 'a', title: 'Alpha' }), task({ id: 'b', title: 'Beta' })]
  let bulk: ReturnType<typeof useBulkList> | null = null
  /** Renders rows through `useBulkList` — the handlers every list shares (the inline title editor where asked for). */
  async function wired(inlineFor: string | null = null) {
    function Harness() {
      bulk = useBulkList(tasks)
      return (
        <ul>
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}}
              inline={inlineFor === t.id ? <input aria-label="Title" /> : undefined} {...bulk!.rowProps(t)} />
          ))}
          {bulk!.render(null)}
        </ul>
      )
    }
    return render(<Harness />)
  }

  it('a link in the row: no app menu, and the browser menu is not suppressed', async () => {
    const r = await wired()
    const li = r.container.querySelector('li[data-task-id="a"]')!
    const link = document.createElement('a')
    link.href = 'https://example.com/origin'
    li.appendChild(link)
    const e = rightClick(link, 12, 20)
    expect(e.defaultPrevented).toBe(false)
    expect(menuButton(r.container)).toBeNull()
    await r.unmount()
  })

  it('the inline title editor: no app menu, so paste and spelling suggestions still work', async () => {
    const r = await wired('a')
    const field = r.container.querySelector('li[data-task-id="a"] input')!
    const e = rightClick(field, 30, 40)
    expect(e.defaultPrevented).toBe(false)
    expect(menuButton(r.container)).toBeNull()
    await r.unmount()
  })

  it('a selection of the row’s text: no app menu, so Copy stays available', async () => {
    const r = await wired()
    const title = r.container.querySelector('li[data-task-id="a"] [data-row-open]')!
    const range = document.createRange()
    range.selectNodeContents(title)
    const selection = document.getSelection()!
    selection.removeAllRanges()
    selection.addRange(range)
    const e = rightClick(title, 30, 40)
    expect(e.defaultPrevented).toBe(false)
    expect(menuButton(r.container)).toBeNull()
    selection.removeAllRanges()
    await r.unmount()
  })

  it('a touch long press: the browser menu is suppressed and no app menu opens', async () => {
    const r = await wired()
    const li = r.container.querySelector('li[data-task-id="a"]')!
    const e = touchContextMenu(li, 60, 80)
    expect(e.defaultPrevented).toBe(true)
    expect(menuButton(r.container)).toBeNull()
    // The same row still answers an ordinary right-click: one gesture, one meaning.
    rightClick(li, 60, 80)
    await waitFor(() => !!menuButton(r.container), 'the menu from a real right-click')
    await r.unmount()
  })

  it('with nothing in the way the browser menu is still taken over', async () => {
    const r = await wired()
    await rightClickUntilMenu(() => r.container.querySelector('li[data-task-id="a"]'), r.container, 10, 20)
    expect(menuButton(r.container)!.getAttribute('aria-label')).toBe('Actions for 1 task')
    await r.unmount()
  })
})

describe('right-click in a list', () => {
  it('opens the actions menu anchored where the pointer was, and Escape closes it', async () => {
    await createTask({ title: 'Call mum' })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => r.container.textContent!.includes('Call mum'))
    await rightClickUntilMenu(() => r.container.querySelector('[data-task-id]'), r.container, 120, 200)
    const trigger = menuButton(r.container)!
    expect(trigger.getAttribute('aria-label')).toBe('Actions for 1 task')
    expect(trigger.style.position).toBe('fixed')
    expect(trigger.style.left).toBe('120px')
    expect(trigger.style.top).toBe('200px')
    escape()
    await waitFor(() => !menuButton(r.container))
    await r.unmount()
  })

  it('a repeating task offers Skip this occurrence, which moves it to its next date (#4062)', async () => {
    const home = await createProject({ name: 'Home' })
    const id = await createTask({ title: 'Water plants', project_id: home, due: { date: '2026-10-27' }, recurrence: 'every day' })
    await createTask({ title: 'Call mum', project_id: home })
    const r = await render(<TaskListView route={{ view: 'project', id: home }} />)
    await waitFor(() => r.container.textContent!.includes('Water plants'))
    await rightClickUntilMenu(() => r.container.querySelector(`[data-task-id="${id}"]`), r.container, 120, 200)
    await waitFor(() => !!menuItem('Skip this occurrence'), 'Skip in the menu')
    await click(menuItem('Skip this occurrence')!)
    await waitFor(async () => ((await db.tasks.get(id))?.due?.date ?? '') > '2026-10-27', 'a later date')
    escape()
    await r.unmount()
    const r2 = await render(<TaskListView route={{ view: 'project', id: home }} />)
    await waitFor(() => r2.container.textContent!.includes('Call mum'))
    await rightClickUntilMenu(() => [...r2.container.querySelectorAll('[data-task-id]')].find((e) => e.textContent?.includes('Call mum')) ?? null, r2.container, 120, 200)
    expect(menuItem('Skip this occurrence')).toBeNull()
    escape()
    await r2.unmount()
  })

  it('Escape returns the focus to the row the menu was opened from', async () => {
    await createTask({ title: 'Call mum' })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => r.container.textContent!.includes('Call mum'))
    await rightClickUntilMenu(() => r.container.querySelector('[data-task-id]'), r.container, 40, 60)
    const row = r.container.querySelector('li[data-task-id]')!
    escape()
    await waitFor(() => !menuButton(r.container), 'the menu to close')
    // The trigger unmounted with it, so focus would be on <body>: it goes back to the row instead.
    await waitFor(() => document.activeElement === row.querySelector('[data-row-open]'), 'focus back on the row')
    await r.unmount()
  })

  it('right-clicking a ticked row targets the whole selection, an unticked row alone', async () => {
    const tasks = [task({ id: 'a', title: 'Alpha' }), task({ id: 'b', title: 'Beta' }), task({ id: 'c', title: 'Gamma' })]
    let bulk: ReturnType<typeof useBulkList> | null = null
    function Harness() {
      bulk = useBulkList(tasks)
      return (
        <ul>
          {tasks.map((t) => <TaskRow key={t.id} task={t} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} {...bulk!.rowProps(t)} />)}
          {bulk!.render(null)}
        </ul>
      )
    }
    const r = await render(<Harness />)
    const row = (id: string) => r.container.querySelector(`li[data-task-id="${id}"]`)!
    // Two ticked: the menu acts on both (the Selection bar's own rule).
    act(() => { bulk!.selection.set(['a', 'b']) })
    await waitFor(() => !!r.container.querySelector('li[data-task-id="a"][data-ticked]'))
    await rightClickUntilMenu(() => row('b'), r.container, 10, 20)
    expect(menuButton(r.container)!.getAttribute('aria-label')).toBe('Actions for 2 tasks')
    escape()
    await waitFor(() => !menuButton(r.container))
    // An unticked row: just itself, and the selection is untouched.
    await rightClickUntilMenu(() => row('c'), r.container, 30, 40)
    expect(menuButton(r.container)!.getAttribute('aria-label')).toBe('Actions for 1 task')
    expect([...bulk!.selection.ticked]).toEqual(['a', 'b'])
    await r.unmount()
  })
})

describe('moving from the right-click menu', () => {
  it('Move to project, a project, then Apply moves the task and it leaves the list (issue #839)', async () => {
    const home = await createProject({ name: 'Project 4' })
    const target = await createProject({ name: 'Project8' })
    const id = await createTask({ title: 'Call mum', project_id: home })
    // The Shell's feedback hosts sit beside the list, as in the app.
    const r = await render(<><TaskListView route={{ view: 'project', id: home }} /><ActionToasts /></>)
    await waitFor(() => r.container.textContent!.includes('Call mum'))
    await rightClickUntilMenu(() => r.container.querySelector(`[data-task-id="${id}"]`), r.container, 120, 200)
    await waitFor(() => !!menuItem('Move to project'), 'the Move to project item')
    await click(menuItem('Move to project')!)
    const option = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes('Project8'))
    await waitFor(() => !!option(), 'the project options')
    await act(async () => { option()!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); option()!.click() })
    // The menu closes and the move is reviewed before it is applied (bulk-edit D6).
    await waitFor(() => !!document.querySelector('[data-assistant-apply]:not([disabled])'), 'the move review')
    await click(document.querySelector('[data-assistant-apply]')!)
    await waitFor(async () => (await db.tasks.get(id))?.project_id === target, 'the task in Project8')
    await waitFor(() => !r.container.querySelector(`[data-task-id="${id}"]`), 'the row leaving the list')
    await r.unmount()
  })
})

describe('moving to another workspace from the right-click menu (#2620)', () => {
  it('lists every workspace\'s projects, and another workspace\'s No project moves the task there with Undo', async () => {
    const { storeWorkspaces } = await import('../lib/workspaces')
    const entry = (id: string, name: string, isDefault: boolean) => ({ id, name, icon: '', color: '', default: isDefault, role: 'owner' as const, ownerId: 'me', members: [], groups: [] })
    await storeWorkspaces([entry('w-p', 'Personal', true), entry('w-work', 'Work', false)])
    const { switchTo } = await import('../lib/workspaces')
    await switchTo('w-work')
    await createProject({ name: 'Launch' })
    await switchTo('w-p')
    const id = await createTask({ title: 'Call mum' })
    const r = await render(<><TaskListView route={{ view: 'inbox' }} /><ActionToasts /></>)
    await waitFor(() => r.container.textContent!.includes('Call mum'))
    await rightClickUntilMenu(() => r.container.querySelector(`[data-task-id="${id}"]`), r.container, 120, 200)
    await waitFor(() => !!menuItem('Move to project'), 'the Move to project item')
    await click(menuItem('Move to project')!)
    const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]
    await waitFor(() => options().some((o) => o.textContent?.includes('Launch')), 'the other workspace\'s project')
    expect(document.querySelector('[data-picker-step]')!.textContent).toContain('Work')
    const workInbox = () => options().filter((o) => o.textContent?.includes('No project'))[1]
    await act(async () => { workInbox().dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); workInbox().click() })
    await waitFor(async () => (await db.tasks.get(id))?.workspace_id === 'w-work', 'the task in Work')
    await waitFor(() => !r.container.querySelector(`[data-task-id="${id}"]`), 'the row leaving the Inbox')
    await r.unmount()
  })
})

describe('the list bindings', () => {
  const ctxOver = (over: Partial<BindingContext> = {}): BindingContext => ({
    route: { view: 'today' }, rows: [], columns: [], board: false, manual: false,
    selectedId: null, setSelectedId: vi.fn(), isReadOnly: () => false,
    taskMap: new Map(), ticked: ['a', 'b'],
    selection: { ticked: new Set(['a', 'b']), toggle: vi.fn(), extendTo: vi.fn(), selectAll: vi.fn(), set: vi.fn(), clear: vi.fn() },
    ui: { pickerFor: null, setPickerFor: vi.fn(), assignFor: null, setAssignFor: vi.fn(), prompt: null, setPrompt: vi.fn(), addingUnder: null, setAddingUnder: vi.fn(), addingBelow: null, setAddingBelow: vi.fn(), addingTo: null, setAddingTo: vi.fn(), openActions: vi.fn() },
    setSelectMode: vi.fn(), toggleComplete: vi.fn(), toggleCollapsed: vi.fn(), startDrag: vi.fn(), setExpandedId: vi.fn(),
    quickAddRef: { current: null }, insertAfter: { current: null }, listRoot: { current: null }, wasDropped: () => false,
    projectReadOnly: false, openRowMenu: vi.fn(), draggingId: null, ...over,
  } as BindingContext)

  it('delegates to the shared row-menu rule, and stays silent while a drag is lifted', async () => {
    const openRowMenu = vi.fn()
    let actions: ReturnType<typeof useListBindings> | null = null
    function Harness({ c }: { c: BindingContext }) {
      actions = useListBindings(c)
      return null
    }
    const r = await render(<Harness c={ctxOver({ openRowMenu })} />)
    const ev = (x: number, y: number) => new MouseEvent('contextmenu', { clientX: x, clientY: y, cancelable: true })
    const ok = ev(55, 66)
    act(() => { actions!.context(ok as never, task({ id: 'b' })) })
    expect(ok.defaultPrevented).toBe(true)
    expect(openRowMenu).toHaveBeenCalledTimes(1)
    expect(openRowMenu.mock.calls[0][1]).toBe(55)
    expect(openRowMenu.mock.calls[0][2]).toBe(66)
    expect(openRowMenu.mock.calls[0][0]).toMatchObject({ id: 'b' })
    // A lifted drag wins: nothing opens (the native menu is still suppressed).
    await r.rerender(<Harness c={ctxOver({ openRowMenu, draggingId: 'a' })} />)
    const during = ev(70, 80)
    act(() => { actions!.context(during as never, task({ id: 'b' })) })
    expect(during.defaultPrevented).toBe(true)
    expect(openRowMenu).toHaveBeenCalledTimes(1)
    // A touch context menu never opens: the hold owns that gesture.
    await r.rerender(<Harness c={ctxOver({ openRowMenu })} />)
    const touch = ev(90, 100)
    Object.defineProperty(touch, 'pointerType', { value: 'touch' })
    act(() => { actions!.context(touch as never, task({ id: 'b' })) })
    expect(touch.defaultPrevented).toBe(true)
    expect(openRowMenu).toHaveBeenCalledTimes(1)
    // A hold's release opens the same menu with no event to guard.
    act(() => { actions!.contextAt(task({ id: 'b' }), 12, 34, document.body) })
    expect(openRowMenu).toHaveBeenCalledTimes(2)
    expect(openRowMenu.mock.calls[1][1]).toBe(12)
    await r.unmount()
  })

  it('the shared rule: the ticked selection in list order when the row is one of it, else the row', () => {
    expect(rowMenuIds(task({ id: 'b' }), new Set(['a', 'b']), ['a', 'b'])).toEqual(['a', 'b'])
    expect(rowMenuIds(task({ id: 'z' }), new Set(['a', 'b']), ['a', 'b'])).toEqual(['z'])
    expect(rowMenuIds(task({ id: 'b' }), new Set(), ['b'])).toEqual(['b'])
    // List order, not the order the rows were ticked in: the review step reads the same either way.
    expect(rowMenuIds(task({ id: 'a' }), new Set(['c', 'a']), ['a', 'b', 'c'])).toEqual(['a', 'c'])
  })
})

// Touch: hold and release (task-row-context-menu). A mouse never sends this gesture:
// the hold arms the row (tint feedback), a release opens the menu at the finger, a
// move ends the hold — a scroll on a plain row, the drag itself on a draggable one —
// on every pointer, coarse included: the row's grip took selection (bulk-actions).
describe('touch hold', () => {
  const TOUCH_ID = 3
  const touch = (target: EventTarget, type: string, x: number, y: number) => act(() => {
    target.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: TOUCH_ID, pointerType: 'touch',
      clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true,
    }))
  })
  const release = (x: number, y: number) => touch(window, 'pointerup', x, y)

  it('a held row arms, and releasing opens its menu at the finger; a move before the hold is a scroll', async () => {
    const spy = vi.fn()
    const r = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onRowMenu={spy} /></ul>)
    const li = r.container.querySelector('li[data-task-id]')!
    // Held still: the row tints (feedback), but nothing opens yet.
    touch(li, 'pointerdown', 40, 60)
    await waitFor(() => li.hasAttribute('data-touch-hold'), 'the row to arm')
    expect(spy).not.toHaveBeenCalled()
    release(44, 64)
    // Coordinates and the row, with no synthetic event to cast (PR review item 8).
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0][0]).toBe(44)
    expect(spy.mock.calls[0][1]).toBe(64)
    expect(spy.mock.calls[0][2]).toBe(li)
    expect(li.hasAttribute('data-touch-hold')).toBe(false)
    // Moved before the hold elapsed: the page scrolls, no menu.
    touch(li, 'pointerdown', 40, 60)
    touch(window, 'pointermove', 90, 60)
    expect(li.hasAttribute('data-touch-hold')).toBe(false)
    release(90, 60)
    expect(spy).toHaveBeenCalledTimes(1)
    await r.unmount()
  })

  it('hold and release on a list row opens the actions menu anchored at the finger', async () => {
    await createTask({ title: 'Call mum' })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => r.container.textContent!.includes('Call mum'), 'the task in the list')
    const li = r.container.querySelector('li[data-task-id]')!
    touch(li, 'pointerdown', 120, 200)
    await waitFor(() => li.hasAttribute('data-touch-hold'), 'the row to arm')
    release(120, 200)
    await waitFor(() => !!menuButton(r.container), 'the menu to open at the finger')
    const trigger = menuButton(r.container)!
    expect(trigger.getAttribute('aria-label')).toBe('Actions for 1 task')
    expect(trigger.style.position).toBe('fixed')
    expect(trigger.style.left).toBe('120px')
    expect(trigger.style.top).toBe('200px')
    await waitFor(() => !!document.querySelector('[data-overlay-root]'), 'the menu panel')
    escape()
    await waitFor(() => !menuButton(r.container), 'the menu to close')
    await r.unmount()
  })

  it('a held row that moves drags instead: the ghost lifts and no menu opens', async () => {
    await createTask({ title: 'Call mum' })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => r.container.textContent!.includes('Call mum'), 'the task in the list')
    const li = r.container.querySelector('li[data-task-id]')!
    touch(li, 'pointerdown', 100, 150)
    await waitFor(() => li.hasAttribute('data-touch-hold'), 'the row to arm')
    touch(window, 'pointermove', 150, 190)
    await waitFor(() => !!document.querySelector('[data-drag-ghost]'), 'the drag to lift')
    // The drag lifted and took over the feedback; the release is a drop, not a menu.
    expect(li.hasAttribute('data-touch-hold')).toBe(false)
    release(150, 190)
    await waitFor(() => !document.querySelector('[data-drag-ghost]'), 'the drag to end')
    expect(menuButton(r.container)).toBeNull()
    await r.unmount()
  })

  it('on a coarse pointer (a phone) the hold arms and opens the menu — selection is the grip\'s', async () => {
    const spy = vi.fn()
    const restore = coarsePointer()
    try {
      const r = await render(<ul><TaskRow task={task({})} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} onRowMenu={spy} /></ul>)
      const li = r.container.querySelector('li[data-task-id]')!
      vi.useFakeTimers()
      try {
        touch(li, 'pointerdown', 40, 60)
        await vi.advanceTimersByTimeAsync(TOUCH_HOLD_MS + 50)
        // One rule on every device: the held row tints, and a release opens its menu.
        expect(li.hasAttribute('data-touch-hold')).toBe(true)
        release(40, 60)
      } finally {
        vi.useRealTimers()
      }
      expect(spy).toHaveBeenCalledTimes(1)
      await r.unmount()
    } finally {
      restore()
    }
  })
})

describe('the menu opens complete (issue 840)', () => {
  it('its first painted panel already holds every item, so it is placed once', async () => {
    await createTask({ title: 'Call mum' })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => r.container.textContent!.includes('Call mum'))
    // Every committed state of the panel's item list, from the first one on.
    const seen: string[] = []
    const items = () => [...document.querySelectorAll('[data-overlay-root] [data-action]')].map((el) => el.getAttribute('data-action')).join(',')
    const observer = new MutationObserver(() => {
      const now = items()
      if (now && now !== seen[seen.length - 1]) seen.push(now)
    })
    observer.observe(document.body, { childList: true, subtree: true, attributes: true })
    await rightClickUntilMenu(() => r.container.querySelector('[data-task-id]'), r.container, 120, 200)
    // The one task's own items (read after the menu mounted) are there in the end…
    await waitFor(() => items().includes('track'), 'the one task’s Start tracking')
    observer.disconnect()
    // …and were there from the first paint: the list never grew under the pointer.
    expect(seen).toEqual([items()])
    escape()
    await r.unmount()
  })
})
