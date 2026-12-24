// @vitest-environment happy-dom
// New board on Filters → Boards (OpenSpec change rule-boards, task 3.5): the
// chooser between an empty board and the Eisenhower matrix template.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { favouritesOf, isFavourite } from '../lib/favourites'
import { createTask, resetDeviceId } from '../lib/ops'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { click, render, type, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { ViewsView } from './ViewsPage'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  history.replaceState(null, '', '/views')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!
const nameInput = () => document.querySelector<HTMLInputElement>('input[aria-label="Dashboard name"]')

async function choose(id: string) {
  await click(button('New dashboard'))
  await waitFor(() => !!document.querySelector('[data-testid="new-board"]'))
  const options = [...document.querySelectorAll('[data-board-choice]')].map((e) => e.getAttribute('data-board-choice'))
  expect(options).toEqual(['empty', 'eisenhower', 'week-ahead'])
  await click(document.querySelector(`[data-board-choice="${id}"] input`)!)
  await click(button('Next'))
  await waitFor(() => !!nameInput())
}

describe('New board chooser', () => {
  it('an empty board as before (spec "Empty board as before")', async () => {
    await render(<ViewsView />)
    await choose('empty')
    expect(nameInput()!.value).toBe('')
    await type(nameInput()!, 'Morning')
    await click(button('Create'))
    await waitFor(async () => (await db.views.count()) === 1)
    const [v] = await db.views.toArray()
    expect(v).toMatchObject({ name: 'Morning', kind: 'dashboard', panels: [] })
    await waitFor(() => location.pathname === `/views/${v.id}`)
  })

  it('the Eisenhower matrix: four unpinned filters, one pinned board (spec "Create the matrix")', async () => {
    await render(<ViewsView />)
    await choose('eisenhower')
    expect(nameInput()!.value).toBe('Eisenhower')
    await click(button('Create'))
    await waitFor(async () => (await db.views.count()) === 5)
    const views = await db.views.toArray()
    const board = views.find((v) => v.kind === 'dashboard')!
    expect(board).toMatchObject({ name: 'Eisenhower', pinned: true })
    expect(board.panels.map((id) => views.find((v) => v.id === id)!.name)).toEqual(['Urgent and important', 'Important, not urgent', 'Urgent, not important', 'Neither'])
    expect(views.filter((v) => v.kind === 'list').every((v) => !v.pinned)).toBe(true)
    expect(favouritesOf(await db.userPrefs.get(USER_PREFS_ID), { projects: [], labels: [], views }).map((f) => f.id)).toEqual([board.id])
    await waitFor(() => location.pathname === `/views/${board.id}`)
  })
})

describe('Built-in views (fewer-destinations D2)', () => {
  it('each row has the saved views’ slots: its count and a menu that pins it (menus-one-order); the header has no count', async () => {
    await createTask({ title: 'Learn the cello', start: 'someday' })
    const r = await render(<ViewsView />)
    const row = (id: string) => r.container.querySelector(`[data-builtin-view="${id}"]`)
    await waitFor(() => row('someday')?.querySelector('[data-builtin-count]')?.textContent === '1', 'the Someday count')
    expect(row('waiting')?.querySelector('[data-builtin-count]')?.textContent).toBe('0')
    expect(row('someday')?.querySelector('button[aria-label="Pin Someday"]')).toBeNull()
    const menu = row('someday')?.querySelector<HTMLButtonElement>('button[aria-label="Menu for view Someday"]')
    expect(menu).not.toBeNull()
    await click(menu!)
    await waitFor(() => [...document.querySelectorAll('[role="menuitem"]')].some((e) => e.textContent?.includes('Pin to sidebar')), 'Pin to sidebar in the menu')
    await click([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((e) => e.textContent?.includes('Pin to sidebar'))!)
    await waitFor(async () => isFavourite(await db.userPrefs.get(USER_PREFS_ID), 'list', 'someday'), 'Someday pinned')
    expect(r.container.querySelector('[data-page-meta]')).toBeNull()
    await r.unmount()
  })
})
