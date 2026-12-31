// @vitest-environment happy-dom
// Add task in the sidebar (OpenSpec change add-task-button D1, issue #1936): from 768 px,
// a named button in the sidebar header (sidebar-room D1) that runs what `q` runs: the list's quick add
// with the view's defaults, else the command bar in Add mode.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { addDaysISO, todayISO } from '../lib/dates'
import { createLabel } from '../lib/labels'
import { createProject, resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { click, minWidthPx, render, type, waitFor } from '../ui/test-utils'
import { navigate, type Route } from './router'
import { Shell } from './Shell'
import { setShortcutHints } from '../lib/shortcutHints'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const original = window.matchMedia

function viewport(width: number) {
  window.matchMedia = ((q: string) => ({
    matches: q.includes('pointer: fine') || minWidthPx(q) <= width, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  viewport(1280)
  setShortcutHints(false)
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { window.matchMedia = original; setShortcutHints(false); vi.unstubAllGlobals() })

const button = () => document.querySelector<HTMLButtonElement>('[data-add-task-button]')
const listField = () => document.querySelector<HTMLTextAreaElement>('[data-quick-add-row] textarea')
const barField = () => document.querySelector<HTMLTextAreaElement>('[data-quick-add-layout="palette"] textarea')

/** Clicks Add task in `route`, types `title` where the focus lands and adds it; returns the saved task. */
async function addFrom(route: Route, title: string) {
  navigate(route)
  const r = await render(<Shell user={user} onLogout={() => {}} />)
  await waitFor(() => !!button() && !!listField(), 'the button and the list quick add')
  await click(button()!)
  await waitFor(() => document.activeElement === listField(), 'the list quick add focused')
  await type(listField()!, title)
  await act(async () => { listField()!.form!.requestSubmit() })
  const find = async () => (await db.tasks.toArray()).find((t) => t.title === title)
  await waitFor(async () => !!(await find()), 'the task')
  const task = (await find())!
  await r.unmount()
  return task
}

describe('Add task in the sidebar', () => {
  it('Today: the list quick add, and the task is due today', async () => {
    const task = await addFrom({ view: 'today' }, 'Water the plants')
    expect(task.due?.date).toBe(todayISO())
  })

  it('Upcoming: the task is due tomorrow', async () => {
    const task = await addFrom({ view: 'upcoming' }, 'Book the car')
    expect(task.due?.date).toBe(addDaysISO(todayISO(), 1))
  })

  it('a project: the task lands in it', async () => {
    const pid = await createProject({ name: 'Work' })
    const task = await addFrom({ view: 'project', id: pid }, 'Draft agenda')
    expect(task.project_id).toBe(pid)
  })

  it('a label: the task carries it', async () => {
    const lid = await createLabel({ name: 'errands' })
    const task = await addFrom({ view: 'label', id: lid }, 'Post the parcel')
    expect(task.labels).toEqual([lid])
  })

  it('a screen without a quick add opens the quick add panel (add-row-c); the task goes to the Inbox', async () => {
    navigate({ view: 'trash' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!button(), 'the button')
    await click(button()!)
    const panelField = () => document.querySelector<HTMLTextAreaElement>('[data-quick-add-panel] textarea')
    await waitFor(() => !!panelField() && document.activeElement === panelField(), 'the panel, focused')
    expect(barField()).toBeNull()
    await type(panelField()!, 'Renew the passport')
    await act(async () => { panelField()!.form!.requestSubmit() })
    await waitFor(async () => (await db.tasks.count()) === 1, 'the task')
    const [task] = await db.tasks.toArray()
    expect([task.title, task.project_id ?? null, task.due ?? null]).toEqual(['Renew the passport', null, null])
    await r.unmount()
  })

  it('is a named button in the header with the `q` key, the key in its tooltip only (sidebar-room D2)', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!button(), 'the button')
    expect(button()!.tagName).toBe('BUTTON')
    expect(button()!.getAttribute('aria-label')).toBe('Add task')
    expect(button()!.getAttribute('aria-keyshortcuts')).toBe('q')
    expect(button()!.closest('[data-sidebar-header]')).not.toBeNull()
    expect(button()!.querySelector('[data-go-hint]')).toBeNull()
    await act(async () => { setShortcutHints(true) })
    expect(button()!.querySelector('[data-go-hint]')).toBeNull()
    await r.unmount()
  })

  it('no Add task row under the space switch: one Add task, in the header', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!button(), 'the button')
    expect(document.querySelectorAll('[data-add-task-button]').length).toBe(1)
    const rows = [...document.querySelectorAll('[data-sidebar-item]')].filter((el) => !el.closest('[data-sidebar-header]'))
    expect(rows.some((el) => /Add task/.test(el.textContent ?? ''))).toBe(false)
    await r.unmount()
  })

  it('Tab from the workspace control reaches Search, then Add task', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!button(), 'the button')
    const header = button()!.closest('[data-sidebar-header]')!
    const focusable = [...header.querySelectorAll<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])')]
    const add = focusable.indexOf(button()!)
    const search = focusable.findIndex((el) => el.hasAttribute('data-palette-button'))
    expect(search).toBeGreaterThan(0)
    expect(add).toBe(search + 1)
    await r.unmount()
  })

  it('the phone drawer has no Add task: the add button is the way to add there', async () => {
    viewport(390)
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-add-button]'), 'the add button')
    expect(button()).toBeNull()
    await r.unmount()
  })
})
