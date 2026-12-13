// @vitest-environment happy-dom
// Back and Forward in the installed app (OpenSpec change installed-app-history, issue #1946):
// in the installed app's own window, from 768 px, the sidebar's header row steps through the
// window's history; in a browser tab and on a phone there are no such buttons.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { click, minWidthPx, render, waitFor } from '../ui/test-utils'
import { navigate } from './router'
import { Shell } from './Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const original = window.matchMedia

function viewport(width: number, standalone: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: q.includes('display-mode') ? standalone : q.includes('pointer: fine') || minWidthPx(q) <= width, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

/** A stand-in for the Navigation API: which steps the window's history has. */
function navigation(canGoBack: boolean, canGoForward: boolean) {
  const target = new EventTarget() as EventTarget & { canGoBack: boolean; canGoForward: boolean }
  target.canGoBack = canGoBack
  target.canGoForward = canGoForward
  vi.stubGlobal('navigation', target)
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { window.matchMedia = original; vi.unstubAllGlobals(); vi.restoreAllMocks() })

const back = () => document.querySelector<HTMLButtonElement>('[data-history-back]')
const forward = () => document.querySelector<HTMLButtonElement>('[data-history-forward]')
const header = () => document.querySelector('[data-sidebar-header]')

describe('Back and Forward in the installed app', () => {
  it('steps through the window history from the sidebar header', async () => {
    viewport(1280, true)
    navigation(true, false)
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!back() && !!forward(), 'Back and Forward')
    expect(header()!.contains(back())).toBe(true)
    expect(back()!.getAttribute('aria-label')).toBe('Back')
    expect(back()!.disabled).toBe(false)
    expect(forward()!.disabled).toBe(true)
    const step = vi.spyOn(history, 'back').mockImplementation(() => {})
    await click(back()!)
    expect(step).toHaveBeenCalledTimes(1)
    await r.unmount()
  })

  it('in a browser tab: no buttons', async () => {
    viewport(1280, false)
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    // Outside the installed app the row holds no slot for them: the header is final once shown.
    await waitFor(() => !!header(), 'the sidebar header')
    expect(back()).toBeNull()
    expect(forward()).toBeNull()
    await r.unmount()
  })

  it('on a phone: no buttons', async () => {
    viewport(390, true)
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!header(), 'the sidebar header')
    expect(back()).toBeNull()
    await r.unmount()
  })
})
