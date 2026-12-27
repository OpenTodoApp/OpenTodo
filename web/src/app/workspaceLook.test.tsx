// @vitest-environment happy-dom
// "Your look in <workspace>" (OpenSpec change workspace-look, task 3.1): a theme per
// side and the tab title are written to the person's own preferences, each starting
// as Same as Appearance, and the reset drops them all.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import type { Workspace } from '../lib/types'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { click, render, waitFor } from '../ui/test-utils'
import WorkspaceLook from './WorkspaceLook'

const ws: Workspace = { id: 'w1', name: 'Work', icon: '', color: '', default: false, role: 'member', ownerId: 'u2' }
const prefs = async () => (await db.userPrefs.get(USER_PREFS_ID)) as { workspace_themes?: string; workspace_titles?: string } | undefined
const select = (k: string) => document.querySelector<HTMLSelectElement>(`select[data-workspace-look="${k}"]`)!

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.unstubAllGlobals() })

async function change(el: HTMLSelectElement | HTMLInputElement, value: string, event = 'change') {
  await act(async () => {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event(event, { bubbles: true }))
  })
}

describe('your look in a workspace', () => {
  it('starts as Same as Appearance, writes a side and the title, and the reset drops them', async () => {
    const r = await render(<WorkspaceLook ws={ws} />)
    await waitFor(() => !!select('dark'), 'rows')
    expect(document.querySelector('[data-testid="workspace-look"] h3')?.textContent).toContain('Your look in Work')
    expect(select('light').value).toBe('*')
    expect(select('dark').value).toBe('*')
    expect(select('picture').value).toBe('*')
    expect(document.querySelector('[data-workspace-look-reset]')).toBeNull()

    await change(select('dark'), '')
    await waitFor(async () => (await prefs())?.workspace_themes === JSON.stringify({ w1: { dark: '' } }), 'dark side written')

    const title = document.querySelector<HTMLInputElement>('input[data-workspace-look="title"]')!
    await change(title, 'Office', 'input')
    await act(async () => { title.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); title.blur() })
    await waitFor(async () => (await prefs())?.workspace_titles === JSON.stringify({ w1: 'Office' }), 'title written')

    await waitFor(() => !!document.querySelector('[data-workspace-look-reset]'), 'reset offered')
    await click(document.querySelector<HTMLButtonElement>('[data-workspace-look-reset]')!)
    await waitFor(async () => { const p = await prefs(); return p?.workspace_themes === '' && p?.workspace_titles === '' }, 'reset')
    await r.unmount()
  })
})
