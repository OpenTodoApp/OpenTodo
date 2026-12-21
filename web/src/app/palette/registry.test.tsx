// @vitest-environment happy-dom
// Guard test (OpenSpec change search-and-command-palette, design D6): every item of
// the project, view, label and section menus has a palette command for that row.
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createTask, resetDeviceId } from '../../lib/ops'
import { undoBatch } from '../../lib/undo'
import type { Label, Project, Section, Task, User, View } from '../../lib/types'
import type { ListState } from '../listActions'
import { render } from '../../ui/test-utils'
import { labelMenuGroups } from '../LabelsView'
import { projectMenuGroups } from '../ProjectHeader'
import { sectionMenuGroups } from '../Sections'
import { viewMenuGroups } from '../ViewsView'
import { HUES, ActionMenu, type ActionGroup } from '../../ui'
import { commands, type PaletteContext } from './registry'
import { readFocus } from '../../lib/focus/state'
import { bulkToast, hideBulkToast } from '../bulk/toastStore'

afterEach(() => { hideBulkToast() })


const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const project = { id: 'p1', name: 'Home', color: '#000', position: 0, archived: false, parent_id: null, created_at: 0, deleted_at: null, _clock: {} } as Project
const view = { id: 'v1', name: 'Deep work', pinned: true, kind: 'list', query: 'p1', position: 0 } as View
const other = { ...view, id: 'v2', name: 'Other', position: 1 } as View
const label = { id: 'l1', name: 'errand', color: '#000', position: 0, created_at: 0, deleted_at: null, _clock: {} } as Label
const label2 = { ...label, id: 'l2', name: 'call', position: 1 } as Label
const section = { id: 's1', name: 'Backlog', project_id: 'p1', position: 0, created_at: 0, deleted_at: null, _clock: {} } as Section

const ctx: PaletteContext = {
  route: { view: 'project', id: 'p1' }, user, today: '2026-10-14', list: null, filterQuery: null, query: '', vimEnabled: false,
  showShortcuts: () => {}, focusQuickAdd: () => false,
  project: { row: project, role: 'owner', shared: false, targets: [{ id: '', name: 'Top level', path: [] }, { id: 'p2', name: 'Work', path: [] }], subCount: 0, openTasks: 2 },
  // A middle row, so neither "Move up" nor "Move down" is disabled.
  view: { row: other, peers: [view, other, { ...view, id: 'v3', position: 2 } as View], isStart: false },
  label: { row: label2, labels: [label, label2, { ...label, id: 'l3', position: 2 } as Label] },
  section: { row: section, first: false, last: false, layout: 'list', count: 1 },
}

async function menuLabels(groups: ActionGroup[], header?: React.ReactNode): Promise<string[]> {
  const r = await render(<ActionMenu label="Menu" groups={groups} header={header} open onOpenChange={() => {}} />)
  const out = [...document.querySelectorAll('[data-menu-label]')].map((e) => e.getAttribute('data-menu-label')!)
  await r.unmount()
  document.body.innerHTML = ''
  return out
}

const noop = () => {}
const menus: [string, () => Promise<string[]>][] = [
  ['project', () => menuLabels(projectMenuGroups(project, { ...ctx.project!, mode: 'companion' }, { rename: noop, pin: noop }), <>{HUES.map((h) => <button key={h.name} data-menu-label={`Colour ${h.name}`} />)}</>)],
  ['view', () => menuLabels(viewMenuGroups(other, ctx.view!.peers, false, { rename: noop, move: noop, pin: noop, startView: noop, remove: noop }))],
  ['label', () => menuLabels(labelMenuGroups(label2, ctx.label!.labels, { rename: noop, move: noop, pin: { checked: false, toggle: noop } }))],
  ['section', () => menuLabels(sectionMenuGroups('Backlog', ctx.section!, { rename: noop, move: noop, remove: noop }))],
]

describe('registry completeness', () => {
  // Items that open a step are shown with a trailing ellipsis.
  const norm = (l: string) => l.replace(/…$/, '')
  const available = new Set(commands(ctx).map((c) => `${c.id.split(':')[0]}|${norm(c.menuLabel ?? '')}`))
  it.each(menus)('every %s menu item has a command', async (kind, labelsOf) => {
    const labels = await labelsOf()
    expect(labels.length).toBeGreaterThan(2)
    const missing = labels.filter((l) => !available.has(`${kind}|${norm(l)}`))
    expect(missing, `no palette command for the ${kind} menu item(s): ${missing.join(', ')}`).toEqual([])
  })

  it('Pin to sidebar is a command for projects and labels too (sidebar-favourites)', () => {
    expect(available.has('project|Pin to sidebar')).toBe(true)
    expect(available.has('label|Pin to sidebar')).toBe(true)
    // The view in this context is pinned: its item reads Unpin from sidebar (menus-one-order).
    expect(available.has('view|Unpin from sidebar')).toBe(true)
  })

  it('Go to Projects opens the All projects page with g Shift+P', () => {
    const go = commands(ctx).find((c) => c.label === 'Go to Projects')
    expect(go?.shortcut).toBe('g Shift+P')
  })

  it('names a planted menu item that has no command', async () => {
    const planted = await menuLabels([{ items: [{ kind: 'action', id: 'x', label: 'Teleport', onSelect: noop }] }])
    expect(planted.filter((l) => !available.has(`project|${norm(l)}`))).toEqual(['Teleport'])
  })
})

describe('Version history (task-panel-timeline D4)', () => {
  it('"Version history of <title>" opens the selected task with its Version history', async () => {
    const task = { id: 't1', title: 'Write the report', completed_at: null, deleted_at: null } as unknown as Task
    const list = { readOnly: () => true, open: () => {}, toggleComplete: () => {} } as unknown as ListState
    const cmds = commands({ ...ctx, project: undefined, view: undefined, label: undefined, section: undefined, route: { view: 'inbox' }, list, task })
    const history = cmds.find((x) => x.id === 'task:history')!
    expect(history.label).toBe('Version history of “Write the report”')
    const { onTaskDialog } = await import('../task-detail/taskDialogs')
    const asked: string[] = []
    const stop = onTaskDialog((id, dialog) => asked.push(`${id}:${dialog}`))
    await history.run()
    stop()
    expect(asked).toEqual(['t1:history'])
    expect(location.pathname).toBe('/task/t1')
  })
})

describe('Focus commands (focus-mode D8)', () => {
  const task = { id: 't1', title: 'Write the report', completed_at: null, deleted_at: null } as unknown as Task
  const list = { readOnly: () => false, open: () => {}, toggleComplete: () => {} } as unknown as ListState
  const base: PaletteContext = { ...ctx, project: undefined, view: undefined, label: undefined, section: undefined, route: { view: 'inbox' } }
  const focusLabels = (c: PaletteContext) => commands(c).filter((x) => /focus/i.test(x.label)).map((x) => x.label)

  it('lists "Start focus on <title>" for the selected task, doing the same as the menu item (focus-everywhere D2)', async () => {
    const cmds = commands({ ...base, list, task })
    expect(focusLabels({ ...base, list, task })).toEqual(['Start focus on “Write the report”', 'Go to Focus'])
    await cmds.find((x) => x.id === 'task:focus')!.run()
    expect(location.pathname).toBe('/focus/t1')
    expect((await readFocus())?.taskId).toBe('t1')
  })

  it('a completed or trashed task has no Start focus', () => {
    expect(commands({ ...base, list, task: { ...task, completed_at: 1 } as Task }).some((x) => x.id === 'task:focus')).toBe(false)
    expect(commands({ ...base, list, task: { ...task, deleted_at: 1 } as Task }).some((x) => x.id === 'task:focus')).toBe(false)
  })

  it('today’s focus: Add or Remove by the task’s state, with `f` on Today (fewer-destinations D5)', () => {
    const add = commands({ ...base, route: { view: 'today' }, list, task, todayFocus: 'add' }).find((x) => x.id === 'task:today-focus')!
    expect([add.label, add.shortcut]).toEqual(['Add “Write the report” to today’s focus', 'f'])
    expect(commands({ ...base, list, task, todayFocus: 'slot' }).find((x) => x.id === 'task:today-focus')?.shortcut).toBeUndefined()
    expect(commands({ ...base, list, task, todayFocus: 'remove' }).find((x) => x.id === 'task:today-focus')?.label).toBe('Remove “Write the report” from today’s focus')
    expect(commands({ ...base, list, task, todayFocus: null }).some((x) => x.id === 'task:today-focus')).toBe(false)
  })

  it('without a selected task only "Go to Focus", with its shortcut', () => {
    expect(focusLabels(base)).toEqual(['Go to Focus'])
    expect(commands(base).find((x) => x.id === 'go:focus')?.shortcut).toBe('g Shift+F')
  })
})

describe('Trash command (single-action undo everywhere)', () => {
  it('task:trash routes through deleteWithUndo: the toast offer, not a bare tombstone', async () => {
    useDatabase(`palette-trash-${Date.now()}-${Math.random()}`)
    resetDeviceId()
    const id = await createTask({ title: 'Write the report' })
    const task = (await db.tasks.get(id))! as unknown as Task
    const list = { readOnly: () => false, open: () => {}, toggleComplete: () => {} } as unknown as ListState
    const base: PaletteContext = { ...ctx, project: undefined, view: undefined, label: undefined, section: undefined, route: { view: 'inbox' } }
    const cmd = commands({ ...base, list, task }).find((x) => x.id === 'task:trash')!
    expect(cmd).toBeTruthy()
    await cmd.run()
    expect(bulkToast()?.undoId).toBeTruthy()
    expect(bulkToast()?.label).toBe('Moved to Trash')
  })
})

// voice-ramble 6.1 (talk-it-into-tasks): "Talk it into tasks" only while the assistant is available, with no default key.
describe('Talk it into tasks', () => {
  it('is listed only when the assistant is available and opens it with capture and the microphone', async () => {
    const { resetAssistantStatus, setAssistantStatus, takeAssistantPrefill } = await import('../../lib/assistantStatus')
    resetAssistantStatus()
    expect(commands(ctx).some((c) => c.id === 'assistant:ramble')).toBe(false)
    setAssistantStatus({ available: false, enabled: false, reason: 'disabled' } as never)
    expect(commands(ctx).some((c) => c.id === 'assistant:ramble')).toBe(false)
    setAssistantStatus({ available: true, enabled: true, reason: '' } as never)
    const ramble = commands(ctx).find((c) => c.id === 'assistant:ramble')!
    expect(ramble.label).toBe('Talk it into tasks')
    expect(ramble.shortcut).toBeUndefined()
    ramble.run()
    expect(takeAssistantPrefill()).toEqual({ skill: 'capture', listen: true })
    resetAssistantStatus()
  })
})

describe('Pin note (notes-home D4)', () => {
  it('is offered while a note is open and writes the note favourite', async () => {
    useDatabase(`palette-pin-note-${Date.now()}`)
    resetDeviceId()
    const base: PaletteContext = { ...ctx, project: undefined, view: undefined, label: undefined, section: undefined, route: { view: 'notes', id: 'n1' } }
    expect(commands({ ...base, note: undefined }).some((c) => c.id.startsWith('note:'))).toBe(false)
    const pinCmd = commands({ ...base, note: { id: 'n1', pinned: false } }).find((c) => c.id === 'note:pin')!
    expect(pinCmd.label).toBe('Pin note')
    await pinCmd.run()
    expect((await db.userPrefs.get('me'))!.favourites).toBe('note:n1')
    expect(commands({ ...base, note: { id: 'n1', pinned: true } }).find((c) => c.id === 'note:unpin')!.label).toBe('Unpin note')
    // Run routine on this note… while a note is open (notes-in-routines).
    expect(commands({ ...base, note: { id: 'n1', pinned: false } }).some((c) => c.id === 'note:run-routine')).toBe(true)
  })
})

// OpenSpec change undo-row-schedule: the palette's Park in Someday is one step of undo history with the toast.
describe('Park in Someday from the palette', () => {
  it('records one step named Moved to Someday, with the Undo toast', async () => {
    useDatabase(`registry-park-${Date.now()}`)
    resetDeviceId()
    const id = await createTask({ title: 'Paint the shed', due: { date: '2026-10-20' } })
    const task = (await db.tasks.get(id))!
    const list = { readOnly: () => false, open: () => {}, toggleComplete: () => {} } as unknown as ListState
    await commands({ ...ctx, project: undefined, view: undefined, label: undefined, section: undefined, route: { view: 'inbox' }, list, task })
      .find((x) => x.id === 'task:park')!.run()
    expect((await db.tasks.get(id))!.start).toBe('someday')
    const steps = await db.assistantUndo.toArray()
    expect(steps.map((s) => s.label)).toEqual(['Moved to Someday'])
    expect(bulkToast()?.undoId).toBe(steps[0].id)
    await undoBatch(steps[0].id)
    const back = (await db.tasks.get(id))!
    expect(back.start ?? null).toBeNull()
    expect(back.due).toEqual({ date: '2026-10-20' })
    hideBulkToast()
  })
})
