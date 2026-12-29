// @vitest-environment happy-dom
// A right-click on a note row opens its menu at the pointer, as a task row's does
// (GitHub issue 3965: it opened at the row's More button, at the window's far edge).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setMeta, useDatabase } from '../../lib/db'
import { createNote } from '../../lib/noteOps'
import { resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { flush, minWidthPx, render, waitFor } from '../../ui/test-utils'
import { NotesPage } from './NotesPage'

const original = window.matchMedia
let run = 0
beforeEach(async () => {
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= 1280, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  useDatabase(`note-row-context-${run++}`)
  resetDeviceId()
  setCurrentUserId('me')
  await setMeta('userId', 'me')
  localStorage.clear()
  history.replaceState(null, '', '/notes')
})
afterEach(() => {
  window.matchMedia = original
  document.body.innerHTML = ''
})

const row = (title: string) =>
  [...document.querySelectorAll<HTMLElement>('[data-note-key]')].find((r) => r.querySelector('[data-note-title]')?.textContent === title)
// The list, where a row spans the window (the wall's sheets keep their own menu).
const toList = () => document.querySelector<HTMLElement>('[data-notes-mode-option="list"]')!.click()
const menuOpen = () => !!document.querySelector('[role="menu"]')

describe("a note row's menu on right-click", () => {
  it('opens at the pointer, and Escape closes it and drops the point', async () => {
    await createNote({ title: 'Recipe', description: 'Flour and eggs.' })
    const r = await render(<NotesPage />)
    await flush()
    toList()
    await waitFor(() => !!row('Recipe')?.querySelector('[data-note-open]') && !document.querySelector('[data-notes-wall]'), 'the row in the list')
    const open = row('Recipe')!.querySelector<HTMLElement>('[data-note-open]')!
    open.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 240, clientY: 130 }))
    await waitFor(menuOpen, 'the menu')
    const point = document.querySelector<HTMLElement>('[data-note-menu-point]')!
    expect(point.style.left).toBe('240px')
    expect(point.style.top).toBe('130px')
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await waitFor(() => !menuOpen(), 'closed')
    await waitFor(() => !document.querySelector('[data-note-menu-point]'), 'the point dropped')
    await r.unmount()
  })

  it('the More button still opens it at the button', async () => {
    await createNote({ title: 'Ideas', description: 'Nothing yet.' })
    const r = await render(<NotesPage />)
    await flush()
    toList()
    await waitFor(() => !!row('Ideas') && !document.querySelector('[data-notes-wall]'), 'the row in the list')
    row('Ideas')!.querySelector<HTMLButtonElement>('[data-note-menu]')!.click()
    await waitFor(menuOpen, 'the menu')
    expect(document.querySelector('[data-note-menu-point]')).toBeNull()
    await r.unmount()
  })
})
