// `w` in a task list (OpenSpec change wont-do-key, GitHub issue #4306): the menus' Won't do
// for the selected task or the ticked tasks; on a Won't do task it reopens it; nothing on a
// task completed as done, a read-only task, or with single-key shortcuts off.
// @vitest-environment happy-dom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '../ui/test-utils'
import type { Task } from '../lib/types'
import { setSingleKeys } from '../lib/singleKeys'
import { keysOf } from '../lib/shortcuts'
import { installShortcutDispatcher, resetShortcutScopes } from './shortcuts/dispatch'
import { useListShortcuts, type ShortcutContext } from './task-list/useListShortcuts'

const runBulk = vi.fn()
vi.mock('./bulk/BulkActions', () => ({ runBulk: (...a: unknown[]) => runBulk(...a), trashTicked: vi.fn(), openDateForTasks: vi.fn() }))

let release = () => {}
beforeEach(() => { runBulk.mockReset(); runBulk.mockResolvedValue(undefined); localStorage.clear(); setSingleKeys(true); release = installShortcutDispatcher() })
afterEach(() => { release(); resetShortcutScopes() })

const press = (key: string) => act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) })

const ctx = (task: Task, ticked: string[] = [], readOnly = false, toggleComplete = vi.fn()): ShortcutContext => ({
  route: { view: 'today' }, projectId: null, rows: [{ task, depth: 0 }], tree: null, board: false, columns: [], tickRows: [task.id], ticked,
  selection: { ticked: new Set(ticked), toggle: vi.fn(), extendTo: vi.fn(), selectAll: vi.fn(), set: vi.fn(), clear: vi.fn() },
  selectedId: task.id, setSelectedId: vi.fn(), manual: false, treeView: false, projectReadOnly: false, projectEditable: true,
  isReadOnly: () => readOnly, taskMap: new Map([[task.id, task]]), today: '2027-01-02',
  ui: { pickerFor: null, setPickerFor: vi.fn(), assignFor: null, setAssignFor: vi.fn(), prompt: null, setPrompt: vi.fn(), addingUnder: null, setAddingUnder: vi.fn(), addingBelow: null, setAddingBelow: vi.fn(), setAddingTo: vi.fn(), openActions: vi.fn() },
  quickAddRef: { current: null }, toggleCollapsed: vi.fn(), toggleComplete, acceptPrompt: vi.fn(), moveToSection: vi.fn(), toggleViewMode: vi.fn(),
  expandedId: null, setExpandedId: vi.fn(),
} as unknown as ShortcutContext)
function Harness({ c }: { c: ShortcutContext }) { useListShortcuts(c); return null }

const open = { id: 't1', title: 'Repaint the fence' } as Task
const dropped = { id: 't1', title: 'Repaint the fence', completed_at: 1, skipped: true, series_id: null } as Task
const done = { id: 't1', title: 'Repaint the fence', completed_at: 1, skipped: false, series_id: null } as Task

describe('w closes as Won\'t do (#4306)', () => {
  it('is registered as w and shown beside Won\'t do', () => {
    expect(keysOf('list.wont-do')).toBe('w')
    expect(keysOf('task.wont-do')).toBe('w')
  })

  it('closes the selected task, or the ticked tasks', async () => {
    const r = await render(<Harness c={ctx(open)} />)
    await press('w')
    expect(runBulk).toHaveBeenLastCalledWith(['t1'], { kind: 'wont-do' })
    await r.rerender(<Harness c={ctx(open, ['t1', 't2', 't3'])} />)
    await press('w')
    expect(runBulk).toHaveBeenLastCalledWith(['t1', 't2', 't3'], { kind: 'wont-do' })
    await r.unmount()
  })

  it('reopens a Won\'t do task and leaves a done one alone', async () => {
    const toggle = vi.fn(async () => {})
    const r = await render(<Harness c={ctx(dropped, [], false, toggle)} />)
    await press('w')
    expect(toggle).toHaveBeenCalledWith('t1', false)
    await r.rerender(<Harness c={ctx(done, [], false, toggle)} />)
    await press('w')
    expect(toggle).toHaveBeenCalledTimes(1)
    expect(runBulk).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('does nothing on a read-only task or with single keys off', async () => {
    const r = await render(<Harness c={ctx(open, [], true)} />)
    await press('w')
    expect(runBulk).not.toHaveBeenCalled()
    await r.rerender(<Harness c={ctx(open)} />)
    setSingleKeys(false)
    await press('w')
    expect(runBulk).not.toHaveBeenCalled()
    await r.unmount()
  })
})
