// `t` and `Shift+M` in a list (date-and-move-keys, issue #3568): the actions menu's
// own date dialog and Move picker, for the ticked tasks, else the selected one.
// @vitest-environment happy-dom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '../ui/test-utils'
import type { Task } from '../lib/types'
import type { BulkList } from './bulk/useBulkList'
import { installShortcutDispatcher, resetShortcutScopes } from './shortcuts/dispatch'
import { useListKeys } from './useListKeys'
import { useListShortcuts, type ShortcutContext } from './task-list/useListShortcuts'

const openDateForTasks = vi.fn<(ids: readonly string[]) => void>()
vi.mock('./bulk/BulkActions', () => ({ runBulk: vi.fn(), trashTicked: vi.fn(), openDateForTasks: (ids: readonly string[]) => openDateForTasks(ids) }))

const task = { id: 't1', title: 'one' } as Task
let release = () => {}
beforeEach(() => { openDateForTasks.mockReset(); release = installShortcutDispatcher() })
afterEach(() => { release(); resetShortcutScopes() })

const press = (key: string, shiftKey = false) => act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })) })

describe('t and Shift+M in a task list', () => {
  const ctx = (ticked: string[], readOnly = false, openActions = vi.fn()): ShortcutContext => ({
    route: { view: 'today' }, projectId: null, rows: [{ task, depth: 0 }], tree: null, board: false, columns: [], tickRows: ['t1'], ticked,
    selection: { ticked: new Set(ticked), toggle: vi.fn(), extendTo: vi.fn(), selectAll: vi.fn(), set: vi.fn(), clear: vi.fn() },
    selectedId: 't1', setSelectedId: vi.fn(), manual: false, treeView: false, projectReadOnly: false, projectEditable: true,
    isReadOnly: () => readOnly, taskMap: new Map([['t1', task]]), today: '2026-12-24',
    ui: { pickerFor: null, setPickerFor: vi.fn(), assignFor: null, setAssignFor: vi.fn(), prompt: null, setPrompt: vi.fn(), addingUnder: null, setAddingUnder: vi.fn(), addingBelow: null, setAddingBelow: vi.fn(), setAddingTo: vi.fn(), openActions },
    quickAddRef: { current: null }, toggleCollapsed: vi.fn(), toggleComplete: vi.fn(), acceptPrompt: vi.fn(), moveToSection: vi.fn(), toggleViewMode: vi.fn(),
    expandedId: null, setExpandedId: vi.fn(),
  } as unknown as ShortcutContext)
  function Harness({ c }: { c: ShortcutContext }) { useListShortcuts(c); return null }

  it('t opens the date dialog for the selected task, or for the ticked tasks', async () => {
    const r = await render(<Harness c={ctx([])} />)
    await press('t')
    expect(openDateForTasks).toHaveBeenLastCalledWith(['t1'])
    await r.rerender(<Harness c={ctx(['t1', 't2'])} />)
    await press('t')
    expect(openDateForTasks).toHaveBeenLastCalledWith(['t1', 't2'])
    await r.unmount()
  })

  it('Shift+M opens the actions menu at Move to project', async () => {
    const openActions = vi.fn()
    const r = await render(<Harness c={ctx([], false, openActions)} />)
    await press('M', true)
    expect(openActions).toHaveBeenCalledWith('move')
    await r.unmount()
  })

  it('a read-only task gets neither', async () => {
    const openActions = vi.fn()
    const r = await render(<Harness c={ctx([], true, openActions)} />)
    await press('t')
    await press('M', true)
    expect(openDateForTasks).not.toHaveBeenCalled()
    expect(openActions).not.toHaveBeenCalled()
    await r.unmount()
  })
})

describe('t and Shift+M in a filter or saved view', () => {
  function Harness({ bulk }: { bulk: BulkList }) {
    useListKeys({ rows: [{ key: 't1', task }], selected: 't1', setSelected: () => {}, openId: null, setOpenId: () => {}, pickerFor: null, setPickerFor: () => {}, onIdleEscape: () => {}, bulk })
    return null
  }

  it('acts on the ticked tasks, else the selected one', async () => {
    const openActions = vi.fn()
    const none = { ticked: [], order: ['t1'], selection: { set: () => {} }, openActions } as unknown as BulkList
    const r = await render(<Harness bulk={none} />)
    await press('t')
    expect(openDateForTasks).toHaveBeenLastCalledWith(['t1'])
    await press('M', true)
    expect(openActions).toHaveBeenCalledWith('move')
    await r.rerender(<Harness bulk={{ ...none, ticked: ['t1', 't2'] } as unknown as BulkList} />)
    await press('t')
    expect(openDateForTasks).toHaveBeenLastCalledWith(['t1', 't2'])
    await r.unmount()
  })
})
