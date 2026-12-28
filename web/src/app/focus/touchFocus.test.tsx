// @vitest-environment happy-dom
// Today's focus by touch (OpenSpec change phone-touch-focus, tasks 2.1–2.5): the task
// menus add and remove by the rules `f` follows, a full focus refuses, a viewer's
// task joins the user's own focus, and every change has Undo. The Daily check's empty
// slot and Add to focus row left with it (fewer-destinations D5).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setFocusStyle } from '../../lib/bento'
import { db } from '../../lib/db'
import { completeTask, createTask, mutate, resetDeviceId } from '../../lib/ops'
import type { Task, User } from '../../lib/types'
import { click, render, type, waitFor } from '../../ui/test-utils'
import { bulkMenuGroups } from '../bulk/BulkActions'
import { bulkToast } from '../bulk/toastStore'
import { flatItems } from '../../ui'
import { undoToast } from '../bulk/UndoToast'
import { resetPanel, setPanelTaskId } from '../panel'
import { navigate } from '../router'
import { Shell } from '../Shell'
import FocusPicker, { focusCandidates } from './FocusPicker'
import { focusMenuState } from './focusRequest'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', createdAt: 0 } as User
const NOW = new Date(2026, 9, 14, 9, 0)
const TODAY = '2026-10-14'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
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

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const review = () => db.review.get('me')
const focusIds = async () => ((await review())?.focus_date === TODAY ? (await review())!.focus.split(',').filter(Boolean) : [])
const task = (title: string, estimate: number | null, extra: Record<string, unknown> = {}) =>
  createTask({ title, due: { date: TODAY }, estimate_minutes: estimate, ...extra })

async function shell(route: Parameters<typeof navigate>[0]) {
  navigate(route)
  return render(<Shell user={user} onLogout={() => {}} />)
}

/** Opens the task panel of `id` and chooses `label` in its menu. */
async function panelMenu(id: string, label: string) {
  await act(async () => setPanelTaskId(id))
  await waitFor(() => !!q('button[aria-label="Task actions"]'), 'the task panel')
  await click(q('button[aria-label="Task actions"]')!)
  await waitFor(() => !!q(`[data-menu-label="${label}"]`), label)
  await click(q(`[data-menu-label="${label}"]`)!)
}

describe('Task menu', () => {
  it('Add to focus, then Remove from focus, each with Undo', async () => {
    const id = await task('Book the dentist', null)
    const r = await shell({ view: 'today' })
    await panelMenu(id, 'Add to today’s focus')
    await waitFor(async () => (await focusIds()).includes(id), 'added')
    await waitFor(() => !!bulkToast()?.undoId, 'Undo offered')
    await panelMenu(id, 'Remove from focus')
    await waitFor(async () => (await focusIds()).length === 0, 'removed')
    await waitFor(() => bulkToast()?.label === 'Book the dentist left today’s focus.', 'the toast')
    await act(async () => { await undoToast(bulkToast()!.undoId!) })
    await waitFor(async () => (await focusIds()).includes(id), 'back after Undo')
    await r.unmount()
  })

  it('Full: a fourth task is refused and nothing is written', async () => {
    const ids = [await task('One', null), await task('Two', null), await task('Three', null)]
    await mutate('review', 'me', { focus_date: TODAY, focus: ids.join(',') })
    const fourth = await task('Four', null)
    const r = await shell({ view: 'today' })
    const before = await db.outbox.count()
    await panelMenu(fourth, 'Add to today’s focus')
    await waitFor(() => bulkToast()?.label === 'Today’s focus holds 3 tasks. Take one out first.', 'the refusal')
    expect(await db.outbox.count()).toBe(before)
    expect(await focusIds()).toEqual(ids)
    await r.unmount()
  })

  it.each(['three', 'bento'] as const)('%s: completing a repeating task frees its focus place for another task', async (style) => {
    await setFocusStyle(style)
    const large = await task('One', 120)
    const repeat = await task('Repeat', 45, { recurrence: 'every day' })
    const small = await task('Three', 20)
    const replacement = await task('Four', 45)
    await mutate('review', 'me', { focus_date: TODAY, focus: [large, repeat, small].join(','), focus_slots: style === 'bento' ? `L:${large},M:${repeat},S:${small}` : '' })
    const r = await shell({ view: 'today' })
    await waitFor(() => document.querySelectorAll('[data-group="focus"] [data-task-id]').length === 3, 'three in focus')
    await act(async () => { await completeTask(repeat) })
    expect((await db.tasks.get(repeat))?.completed_at).toBeNull() // The series stays open for tomorrow.
    await waitFor(() => document.querySelectorAll('[data-group="focus"] [data-task-id]').length === 2, 'the completed occurrence leaves focus')
    await panelMenu(replacement, style === 'bento' ? 'Put in a slot' : 'Add to today’s focus')
    await waitFor(async () => (await focusIds()).includes(replacement), 'the replacement joins focus')
    expect(await focusIds()).toEqual(style === 'bento' ? [large, replacement, small] : [large, small, replacement])
    await act(async () => navigate({ view: 'today' }))
    await waitFor(() => document.querySelectorAll('[data-group="focus"] [data-task-id]').length === 3, 'three in focus again')
    await r.unmount()
  })

  it('Completing a non-repeating task also frees its focus place', async () => {
    const ids = [await task('One', null), await task('Two', null), await task('Three', null)]
    const replacement = await task('Four', null)
    await mutate('review', 'me', { focus_date: TODAY, focus: ids.join(',') })
    const r = await shell({ view: 'today' })
    await waitFor(() => document.querySelectorAll('[data-group="focus"] [data-task-id]').length === 3, 'three in focus')
    await act(async () => { await completeTask(ids[1]) })
    await panelMenu(replacement, 'Add to today’s focus')
    await waitFor(async () => (await focusIds()).includes(replacement), 'the replacement joins focus')
    expect(await focusIds()).toEqual([ids[0], ids[2], replacement])
    await r.unmount()
  })

  it('Bento without an estimate: Put in a slot opens the slot menu; Medium places it', async () => {
    await setFocusStyle('bento')
    const id = await task('Sort the photos', null)
    const r = await shell({ view: 'today' })
    await panelMenu(id, 'Put in a slot')
    await waitFor(() => !!q('[data-testid="bento-chooser"]'), 'the slot menu')
    expect([...document.querySelectorAll('[data-bento-pick]')].map((b) => b.getAttribute('data-bento-pick'))).toEqual(['L', 'M', 'S'])
    await click(q('[data-bento-pick="M"]')!)
    await waitFor(async () => (await review())?.focus_slots === `M:${id}`, 'in Medium')
    await waitFor(() => bulkToast()?.label === 'Sort the photos is in the Medium slot.', 'the toast')
    await r.unmount()
  })

  it('Viewer of a shared project: the task joins the user’s own focus', async () => {
    const shared = 'shared-project'
    await db.projects.put({ id: shared, name: 'Household', color: null, parent_id: null, position: 0, archived: false, deleted_at: null, created_at: 0, _clock: {} } as never)
    await db.memberships.put({ projectId: shared, role: 'viewer', ownerId: 'other', members: [] })
    await db.tasks.put({ ...(await db.tasks.get(await task('Mine', 20)))!, id: 'bins', title: 'Bins', project_id: shared })
    const r = await shell({ view: 'today' })
    await panelMenu('bins', 'Add to today’s focus')
    await waitFor(async () => (await focusIds()).includes('bins'), 'in focus')
    await r.unmount()
  })
})

describe('Actions menu (the phone’s selection bar, right-click, More)', () => {
  const one = { id: 't1', title: 'Write the report', project_id: null, labels: [], completed_at: null, deleted_at: null } as unknown as Task
  const items = (focus: ReturnType<typeof focusMenuState>, tasks: Task[] = [one]) => flatItems(bulkMenuGroups(tasks.map((x) => x.id),
    { tasks, labels: [], projects: [], sections: [], memberships: new Map(), runningTask: null, focus }, { review: () => {}, pickDate: () => {}, schedule: () => {} }))
  it('One task offers the focus command by style and state; several tasks do not', () => {
    const today = { focus: 't1', focus_date: TODAY }
    expect(focusMenuState(one, null, null, TODAY)).toBe('add')
    expect(focusMenuState(one, null, { focus_style: 'bento' }, TODAY)).toBe('slot')
    expect(focusMenuState(one, today, { focus_style: 'bento' }, TODAY)).toBe('remove')
    expect(focusMenuState({ ...one, completed_at: 1 }, today, null, TODAY)).toBeNull()
    expect(items('add').find((i) => i.id === 'today-focus')?.label).toBe('Add to today’s focus')
    expect(items('slot').find((i) => i.id === 'today-focus')?.label).toBe('Put in a slot')
    expect(items('remove').find((i) => i.id === 'today-focus')?.label).toBe('Remove from focus')
    expect(items('add', [one, { ...one, id: 't2' }]).some((i) => i.id === 'today-focus')).toBe(false)
  })
})

describe('Picker candidates', () => {
  const t = (id: string, over: Partial<Task> = {}) => ({ id, title: id, project_id: null, labels: [], completed_at: null, deleted_at: null, due: null, estimate_minutes: null, priority: 4, ...over }) as unknown as Task
  it('Today first, fitting estimates first, then none, then the rest; focused, completed and archived tasks are out', () => {
    const tasks = [
      t('later-fit', { estimate_minutes: 20 }),
      t('today-big', { due: { date: TODAY }, estimate_minutes: 120 }),
      t('today-none', { due: { date: TODAY } }),
      t('today-fit', { due: { date: TODAY }, estimate_minutes: 10 }),
      t('focused', { due: { date: TODAY }, estimate_minutes: 10 }),
      t('done', { due: { date: TODAY }, completed_at: 1 }),
      t('archived', { due: { date: TODAY }, project_id: 'old' }),
    ]
    const list = focusCandidates(tasks, new Set(['old']), ['focused'], TODAY, 'S')
    expect(list.map((x) => `${x.today ? 'T' : 'O'}:${x.task.id}`)).toEqual(['T:today-fit', 'T:today-none', 'T:today-big', 'O:later-fit'])
  })

  it('a task assigned to someone else is not among today\'s', () => {
    const list = focusCandidates([t('theirs', { due: { date: TODAY }, assignee_id: 'ana' }), t('mine', { due: { date: TODAY }, assignee_id: 'me' })], new Set(), [], TODAY, null, 'me')
    expect(list.map((x) => `${x.today ? 'T' : 'O'}:${x.task.id}`)).toEqual(['T:mine', 'O:theirs'])
  })

  it('nests subtasks under their parent within the same group, keeping orphan subtasks at root', () => {
    const tasks = [
      t('parent', { title: 'Parent task', due: { date: TODAY }, estimate_minutes: 120 }),
      t('child-fit', { title: 'Quick child', parent_id: 'parent', due: { date: TODAY }, estimate_minutes: 10 }),
      t('grandchild', { title: 'Grandchild', parent_id: 'child-fit', due: { date: TODAY } }),
      t('orphan', { title: 'Orphan', parent_id: 'focused-parent', due: { date: TODAY } }),
      t('focused-parent', { title: 'Focused parent', due: { date: TODAY } }),
    ]
    const list = focusCandidates(tasks, new Set(), ['focused-parent'], TODAY, 'S')
    expect(list.map((x) => ({ id: x.task.id, path: x.path }))).toEqual([
      { id: 'orphan', path: [] },
      { id: 'parent', path: [] },
      { id: 'child-fit', path: ['Parent task'] },
      { id: 'grandchild', path: ['Parent task', 'Quick child'] },
    ])
  })
})

describe('FocusPicker', () => {
  it('shows only Today tasks on open with nested subtasks, and searches all tasks on input', async () => {
    const parentId = await task('Prepare report', 60)
    await task('Draft outline', 15, { parent_id: parentId })
    await createTask({ title: 'Future task', due: { date: '2026-10-20' } })
    const r = await render(<FocusPicker request={{ mode: 'task', slot: null }} onClose={() => {}} />)
    await waitFor(() => !!q('[data-testid="focus-picker"] [role="option"]'), 'picker options')

    const options = () => [...document.querySelectorAll<HTMLElement>('[data-testid="focus-picker"] [role="option"]')]
    const headings = () => [...document.querySelectorAll<HTMLElement>('[data-testid="focus-picker"] li[role="presentation"]')].map((h) => h.textContent)

    expect(headings()).toEqual(['Today'])
    expect(options().map((o) => o.textContent)).toEqual(['Prepare report1h', 'Draft outline15m'])
    expect(options()[0].style.paddingInlineStart).toBe('8px')
    expect(options()[1].style.paddingInlineStart).toBe('24px')

    const search = q<HTMLInputElement>('[data-testid="focus-picker"] input')!
    await type(search, 'future')
    await waitFor(() => options().length === 1 && options()[0].textContent === 'Future task', 'filtered other task')
    expect(headings()).toEqual(['Other tasks'])

    await type(search, 'outline')
    await waitFor(() => options().length === 1 && options()[0].textContent === 'Draft outlinePrepare report', 'filtered subtask with parent context')
    await r.unmount()
  })

  it('lists the other tasks on open when Today has none', async () => {
    await createTask({ title: 'Future task', due: { date: '2026-10-20' } })
    const r = await render(<FocusPicker request={{ mode: 'task', slot: null }} onClose={() => {}} />)
    await waitFor(() => !!q('[data-testid="focus-picker"] [role="option"]'), 'picker options')
    const options = [...document.querySelectorAll<HTMLElement>('[data-testid="focus-picker"] [role="option"]')]
    expect(options.map((o) => o.textContent)).toEqual(['Future task'])
    await r.unmount()
  })
})
