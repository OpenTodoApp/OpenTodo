// @vitest-environment happy-dom
// The sidebar's spaces (OpenSpec changes notes-space and habits-space, app-shell "Sidebar spaces").
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { todayISO } from '../lib/dates'
import { db } from '../lib/db'
import { setFavourite } from '../lib/favourites'
import { setHabitsOn } from '../lib/habitPrefs'
import { createNote } from '../lib/noteOps'
import { completeTask, createProject, createTask, resetDeviceId, updateTask } from '../lib/ops'
import { currentSpace, readSpace, setSpace, SPACE_KEY, spaceOfView } from '../lib/sidebarSpace'
import type { User } from '../lib/types'
import { storeWorkspaces } from '../lib/workspaces'
import { click, key, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Sidebar } from './Sidebar'
import { useSpacePositionKeys } from './SpaceSwitch'
import { useShortcutDispatcher } from './shortcuts'
import { setShortcutHints } from '../lib/shortcutHints'
import { act } from 'react'
import { shortcut } from '../lib/shortcuts'
import { resetSidebarLayout } from './sidebarLayout'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  resetSidebarLayout()
  resetPanel()
  setSpace('tasks')
  history.replaceState(null, '', '/')
})

const segment = (c: HTMLElement, id: 'tasks' | 'notes' | 'habits') => c.querySelector<HTMLButtonElement>(`[data-space-switch] [data-segment="${id}"]`)!

describe('spaceOfView (D3)', () => {
  it('maps notes to Notes, task screens to Tasks and keeps neutral screens', () => {
    expect(spaceOfView('notes')).toBe('notes')
    for (const v of ['inbox', 'today', 'project', 'task', 'label', 'view', 'day', 'loop', 'focus', 'review', 'anytime']) expect(spaceOfView(v)).toBe('tasks')
    for (const v of ['settings', 'help', 'import', 'theme-editor', 'ask', 'trash']) expect(spaceOfView(v)).toBeNull()
  })

  it('every space keeps its named key (space-switch-keys D1)', () => {
    expect(['go.start', 'go.notes', 'go.habits', 'go.goals', 'go.people'].map((id) => shortcut(id).keys[0])).toEqual(['g Shift+V', 'g e', 'g Shift+H', 'g Shift+G', 'g Shift+O'])
  })

  it('spaceOfView maps habits to Habits', () => {
    expect(spaceOfView('habits')).toBe('habits')
  })

  it('a stored habits space reads as Tasks while Habits is off', () => {
    expect(readSpace('habits', ['tasks', 'notes'])).toBe('tasks')
    expect(readSpace('habits', ['tasks', 'notes', 'habits'])).toBe('habits')
    expect(readSpace('notes', [])).toBe('tasks')
  })

  it('is remembered on the device and holds for the visit without storage', () => {
    setSpace('notes')
    expect(localStorage.getItem(SPACE_KEY)).toBe('notes')
    expect(currentSpace()).toBe('notes')
  })
})

describe('the switch', () => {
  it('Switch to Notes: opens /notes and shows All notes instead of the task destinations', async () => {
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => !!segment(r.container, 'notes'), 'the switch')
    expect(segment(r.container, 'tasks').getAttribute('aria-checked')).toBe('true')
    expect(r.container.querySelector('[data-destination="inbox"]')).not.toBeNull()
    await click(segment(r.container, 'notes'))
    expect(location.pathname).toBe('/notes')
    expect(currentSpace()).toBe('notes')
    await r.unmount()
  })

  it('with two spaces a click on the chosen one flips to the other (#4087)', async () => {
    navigate({ view: 'today' })
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => !!segment(r.container, 'notes'), 'the switch')
    await click(segment(r.container, 'tasks'))
    expect(location.pathname).toBe('/notes')
    expect(currentSpace()).toBe('notes')
    await r.unmount()
  })

  it('the switch fills the row in every space (sidebar-edge-toggle D1, habits-space D1)', async () => {
    await setHabitsOn(true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => !!segment(r.container, 'habits'), 'the switch')
    const row = () => r.container.querySelector<HTMLElement>('[data-space-switch]')!
    const before = row().className
    expect(before.split(' ')).toContain('w-full')
    const named = () => [...row().querySelectorAll('[data-segment-label]')].map((el) => el.textContent)
    expect(named()).toEqual(['Tasks'])
    for (const [view, label] of [['notes', 'Notes'], ['habits', 'Habits']] as const) {
      await r.rerender(<Sidebar route={{ view }} user={user} />)
      await waitFor(() => segment(r.container, view).getAttribute('aria-checked') === 'true', `the ${label} space`)
      expect(row().className).toBe(before)
      expect(named()).toEqual([label])
    }
    // The scroller that holds it keeps its scrollbar's room in every space (index.css, `[data-sidebar-scroll]`).
    expect(row().closest('[data-sidebar-scroll]')).not.toBeNull()
    await r.unmount()
  })

  it('the Notes space lists All notes, Pinned in the favourites order and the projects that hold notes', async () => {
    const home = await createProject({ name: 'Home' })
    await createProject({ name: 'Empty' })
    const wifi = await createNote({ title: 'Wi-Fi', project_id: home })
    const packing = await createNote({ title: 'Packing list' })
    await createNote({ title: 'Trip', project_id: home })
    await setFavourite('note', packing, true)
    await setFavourite('note', wifi, true)
    const r = await render(<Sidebar route={{ view: 'notes' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-testid="sidebar-notes-collections"]'), 'the Notes groups')
    expect(r.container.querySelector('[data-destination="notes"]')!.getAttribute('aria-current')).toBe('page')
    expect(r.container.querySelector('[data-destination="inbox"]')).toBeNull()
    expect(r.container.querySelector('[data-project-id]')).toBeNull()
    const pinned = [...r.container.querySelectorAll('[data-testid="sidebar-notes-pinned"] [data-space-note]')].map((e) => e.textContent)
    expect(pinned).toEqual(['Packing list', 'Wi-Fi'])
    const collections = [...r.container.querySelectorAll('[data-testid="sidebar-notes-collections"] [data-space-collection]')].map((e) => e.textContent)
    expect(collections).toEqual(['Home2'])
    await r.unmount()
  })

  it('Settings keeps the space; a task screen shows Tasks', async () => {
    setSpace('notes')
    const r = await render(<Sidebar route={{ view: 'settings' }} user={user} />)
    await waitFor(() => !!segment(r.container, 'notes'), 'the switch')
    expect(segment(r.container, 'notes').getAttribute('aria-checked')).toBe('true')
    await r.rerender(<Sidebar route={{ view: 'project', id: 'p1' }} user={user} />)
    await waitFor(() => segment(r.container, 'tasks').getAttribute('aria-checked') === 'true')
    expect(currentSpace()).toBe('tasks')
    await r.unmount()
  })

  it('pinned notes leave the Tasks space Favourites group', async () => {
    const wifi = await createNote({ title: 'Wi-Fi' })
    await setFavourite('note', wifi, true)
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-destination="inbox"]'))
    expect(r.container.querySelector('[data-testid="sidebar-favourites"]')).toBeNull()
    await r.unmount()
  })

  it('an open New project form survives a trip to the Notes space', async () => {
    await createProject({ name: 'Home' })
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-project-id]'), 'the projects')
    await click(r.container.querySelector('[data-sidebar-group="Projects"] button[aria-label="Add or fold projects"]')!)
    const newProject = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes('New project'))
    await waitFor(() => !!newProject(), 'the + menu')
    await click(newProject()!)
    const form = () => r.container.querySelector('form[data-new-project-form]')
    await waitFor(() => !!form(), 'the form')
    await r.rerender(<Sidebar route={{ view: 'notes' }} user={user} />)
    await waitFor(() => !r.container.querySelector('[data-project-id]'), 'the Notes space')
    expect(form()).toBeNull()
    await r.rerender(<Sidebar route={{ view: 'inbox' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-project-id]'), 'the Tasks space')
    expect(form()).not.toBeNull()
    await r.unmount()
  })
})

/** Notes off in the current workspace (workspace-feature-switches). */
async function notesOff() {
  await storeWorkspaces([{ id: 'w-p', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1', members: [{ userId: 'u1', name: 'Ada', role: 'owner' }], groups: [], features: { notes: false } }])
}

const switchOptions = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('[data-space-switch] [data-segment]')].map((b) => b.dataset.segment)

describe('which spaces are on (habits-space D3)', () => {
  it('Notes and Habits off: no switch', async () => {
    await notesOff()
    await setHabitsOn(false)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => !!r.container.querySelector('[data-destination="inbox"]'), 'the sidebar')
    await waitFor(async () => (await db.workspaces.count()) === 1)
    await waitFor(() => !r.container.querySelector('[data-space-switch]'), 'no switch')
    await r.unmount()
  })

  it('Notes off, Habits on: Tasks and Habits', async () => {
    await notesOff()
    await setHabitsOn(true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => switchOptions(r.container).join() === 'tasks,habits', 'Tasks and Habits')
    await r.unmount()
  })

  it('A stored space that is off: the Tasks space, and no Habits option', async () => {
    setSpace('habits')
    await setHabitsOn(false)
    const r = await render(<Sidebar route={{ view: 'settings' }} user={user} />)
    await waitFor(() => switchOptions(r.container).join() === 'tasks,notes', 'Tasks and Notes')
    expect(segment(r.container, 'tasks').getAttribute('aria-checked')).toBe('true')
    expect(r.container.querySelector('[data-destination="inbox"]')).not.toBeNull()
    // Nothing written: the device keeps what it stored.
    expect(localStorage.getItem(SPACE_KEY)).toBe('habits')
    await r.unmount()
  })

  it('the rail stacks three named icons', async () => {
    await setHabitsOn(true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} collapsed />)
    await waitFor(() => switchOptions(r.container).length === 3, 'three icons')
    const buttons = [...r.container.querySelectorAll<HTMLElement>('[data-space-switch] [data-segment]')]
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Tasks', 'Notes', 'Habits'])
    expect(buttons.map((b) => b.getAttribute('data-tip'))).toEqual(['Tasks', 'Notes', 'Habits'])
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false'])
    await r.unmount()
  })
})

async function habit(title: string, extra: Record<string, unknown> = {}): Promise<string> {
  const id = await createTask({ title, due: { date: todayISO() }, recurrence: 'every day' })
  await updateTask(id, { habit: true, ...extra })
  return id
}

const habitRow = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-space-habit="${id}"]`)

describe('the Habits space (habits-space D4, D5)', () => {
  it('Switch to Habits: the screen opens, the parts of the day with today\'s marks, a folded Graduated group', async () => {
    const run = await habit('Run', { day_part: 'morning' })
    await completeTask(run, { today: todayISO() })
    const read = await habit('Read', { evening: true })
    const floss = await habit('Floss', { habit_graduated_at: 1 })
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => !!segment(r.container, 'habits'), 'the switch')
    await click(segment(r.container, 'habits'))
    expect(location.pathname).toBe('/habits')
    await r.rerender(<Sidebar route={{ view: 'habits' }} user={user} />)
    await waitFor(() => !!habitRow(r.container, read), 'the habit rows')
    expect(r.container.querySelector('[data-destination="habits"]')!.getAttribute('aria-current')).toBe('page')
    expect(r.container.querySelector('[data-destination="inbox"]')).toBeNull()
    expect(r.container.querySelector('[data-testid="sidebar-habits-morning"]')!.contains(habitRow(r.container, run))).toBe(true)
    expect(r.container.querySelector('[data-testid="sidebar-habits-evening"]')!.contains(habitRow(r.container, read))).toBe(true)
    expect(habitRow(r.container, run)!.querySelector('[data-today-mark]')!.getAttribute('data-today-mark')).toBe('done')
    expect(habitRow(r.container, run)!.getAttribute('aria-label')).toBe('Run, done today')
    expect(habitRow(r.container, read)!.querySelector('[data-today-mark]')!.getAttribute('data-today-mark')).toBe('due')
    // Folded: the Graduated group shows its heading and count, not Floss.
    const graduated = r.container.querySelector('[data-testid="sidebar-habits-graduated"]')!
    expect(graduated.querySelector('button[aria-expanded]')!.getAttribute('aria-expanded')).toBe('false')
    expect(habitRow(r.container, floss)).toBeNull()
    await click(graduated.querySelector('button[aria-expanded]')!)
    expect(habitRow(r.container, floss)).not.toBeNull()
    // No row menu: a habit's actions are on its page.
    expect(r.container.querySelector('[data-sidebar-habits] [aria-haspopup]')).toBeNull()
    await r.unmount()
  })

  it('the row is named \'Read, due today\'', async () => {
    const read = await habit('Read', { evening: true })
    const r = await render(<Sidebar route={{ view: 'habits' }} user={user} />)
    await waitFor(() => !!habitRow(r.container, read), 'the row')
    expect(habitRow(r.container, read)!.getAttribute('aria-label')).toBe('Read, due today')
    await r.unmount()
  })

  it('a habit with no occurrence today has no mark', async () => {
    const id = await createTask({ title: 'Swim', due: { date: '2099-01-05' }, recurrence: 'every week' })
    await updateTask(id, { habit: true })
    const r = await render(<Sidebar route={{ view: 'habits' }} user={user} />)
    await waitFor(() => !!habitRow(r.container, id), 'the row')
    expect(habitRow(r.container, id)!.querySelector('[data-today-mark]')).toBeNull()
    expect(habitRow(r.container, id)!.getAttribute('aria-label')).toBe('Swim')
    await r.unmount()
  })

  it('A check-in on another device: the row shows the done mark after sync', async () => {
    const read = await habit('Read', { evening: true })
    const r = await render(<Sidebar route={{ view: 'habits' }} user={user} />)
    await waitFor(() => habitRow(r.container, read)?.querySelector('[data-today-mark]')?.getAttribute('data-today-mark') === 'due', 'due')
    // The local rows change as a pulled op would change them.
    await completeTask(read, { today: todayISO() })
    await waitFor(() => habitRow(r.container, read)?.querySelector('[data-today-mark]')?.getAttribute('data-today-mark') === 'done', 'done after sync')
    await r.unmount()
  })

  it('A habit from the sidebar: its page opens and the Habits space stays', async () => {
    const read = await habit('Read', { evening: true })
    const r = await render(<Sidebar route={{ view: 'habits' }} user={user} />)
    await waitFor(() => !!habitRow(r.container, read), 'the row')
    await click(habitRow(r.container, read)!)
    expect(location.pathname).toBe(`/habits/${read}`)
    await r.rerender(<Sidebar route={{ view: 'habits', id: read }} user={user} />)
    await waitFor(() => habitRow(r.container, read)?.getAttribute('aria-current') === 'page', 'the row current')
    expect(segment(r.container, 'habits').getAttribute('aria-checked')).toBe('true')
    expect(currentSpace()).toBe('habits')
    await r.unmount()
  })

  it('A habit in a task list: Today keeps the Tasks space', async () => {
    const read = await habit('Read', { evening: true })
    setSpace('tasks')
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => !!segment(r.container, 'habits'), 'the switch')
    await completeTask(read, { today: todayISO() })
    await r.rerender(<Sidebar route={{ view: 'today' }} user={user} />)
    expect(segment(r.container, 'tasks').getAttribute('aria-checked')).toBe('true')
    expect(currentSpace()).toBe('tasks')
    await r.unmount()
  })

  it('Offline: the space and its rows from local data, with no request', async () => {
    const read = await habit('Read', { evening: true })
    const fetch = vi.fn(async () => { throw new TypeError('offline') })
    vi.stubGlobal('fetch', fetch)
    const r = await render(<Sidebar route={{ view: 'notes' }} user={user} />)
    await waitFor(() => !!segment(r.container, 'habits'), 'the switch')
    await click(segment(r.container, 'habits'))
    await r.rerender(<Sidebar route={{ view: 'habits' }} user={user} />)
    await waitFor(() => !!habitRow(r.container, read), 'the rows')
    expect(fetch).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
    await r.unmount()
  })
})

/** The shell's part: the one key listener and `g 1` to `g 5` (space-switch-digits D1). */
function Keys() {
  useShortcutDispatcher()
  useSpacePositionKeys()
  return null
}

const pressG = async (digit: string) => {
  ;(document.activeElement as HTMLElement | null)?.blur()
  await key(document.body, 'g')
  await key(document.body, digit)
}

describe('position keys and digits (space-switch-digits)', () => {
  it('g then a digit opens the space at that position', async () => {
    await setHabitsOn(true)
    navigate({ view: 'today' })
    const r = await render(<><Keys /><Sidebar route={{ view: 'today' }} user={user} /></>)
    await waitFor(() => switchOptions(r.container).join() === 'tasks,notes,habits', 'three spaces')
    await pressG('3')
    await waitFor(() => location.pathname === '/habits' && currentSpace() === 'habits', 'Habits')
    await pressG('2')
    await waitFor(() => location.pathname === '/notes' && currentSpace() === 'notes', 'Notes')
    await r.unmount()
  })

  it('a digit with no space does nothing', async () => {
    await setHabitsOn(true)
    navigate({ view: 'today' })
    const r = await render(<><Keys /><Sidebar route={{ view: 'today' }} user={user} /></>)
    await waitFor(() => switchOptions(r.container).length === 3, 'three spaces')
    await pressG('5')
    expect(location.pathname).toBe('/today')
    expect(currentSpace()).toBe('tasks')
    await r.unmount()
  })

  it('names each option with its position key and draws the digits only while hints are on', async () => {
    await setHabitsOn(true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} />)
    await waitFor(() => switchOptions(r.container).length === 3, 'three spaces')
    const digits = () => [...r.container.querySelectorAll('[data-space-switch] [data-segment-hint]')].map((k) => k.textContent)
    expect(digits()).toEqual([])
    await act(async () => { setShortcutHints(true) })
    expect(digits()).toEqual(['1', '2', '3'])
    await act(async () => { segment(r.container, 'habits').dispatchEvent(new FocusEvent('focusin', { bubbles: true })) })
    expect(document.querySelector('[role="tooltip"] [data-key-sequence]')?.textContent).toMatch(/G.*3/)
    await act(async () => { setShortcutHints(false) })
    await r.unmount()
  })

  it('the rail draws the same digits while hints are on', async () => {
    await setHabitsOn(true)
    setShortcutHints(true)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} collapsed />)
    await waitFor(() => switchOptions(r.container).length === 3, 'three icons')
    expect([...r.container.querySelectorAll('[data-space-switch] [data-space-digit]')].map((k) => k.textContent)).toEqual(['1', '2', '3'])
    setShortcutHints(false)
    await r.unmount()
  })
})
