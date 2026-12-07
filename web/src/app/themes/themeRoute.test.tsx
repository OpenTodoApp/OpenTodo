// @vitest-environment happy-dom
// Opening a theme link on this instance (theme-library D3, task 3.1): /theme keeps
// the payload on the device and moves the address to Appearance without the
// fragment; the link waits through sign-in for at most an hour and opens once in
// the Add theme sheet; a damaged link says so; nothing carries the payload out.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { resetDeviceId } from '../../lib/ops'
import { encodeThemePayload } from '../../lib/theme/link'
import { captureThemeLink, hasPendingThemeLink, PENDING_THEME_LINK, PENDING_THEME_LINK_MS, takePendingThemeLink } from '../../lib/theme/pendingLink'
import type { ThemeDocument } from '../../lib/theme/format'
import nord from '../../lib/theme/builtin/nord.json'
import { render, waitFor } from '../../ui/test-utils'
import { AppearanceSection } from '../AppearanceSection'
import { navigate, useRoute } from '../router'
import { followPendingThemeLink, openThemeLinkAtStart } from '../themeLink'

const DARK = { ...(nord as unknown as ThemeDocument), id: 'harbour-dark', name: 'Harbour Dark' }
const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
/** The route the app renders, as the router reports it. */
function RouteProbe() {
  const r = useRoute()
  return <i data-route={r.view === 'settings' ? `settings/${r.section ?? ''}/${r.page ?? ''}` : r.view} />
}

let bodies: string[] = []
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  bodies = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => { bodies.push(String(url) + String(init?.body ?? '')); return new Response('{}', { status: 404 }) }))
})
afterEach(() => vi.unstubAllGlobals())

describe('/theme', () => {
  it('keeps the payload once', async () => {
    const payload = await encodeThemePayload([DARK])
    expect(captureThemeLink({ pathname: '/theme', hash: `#t=${payload}` }, 1000)).toBe(true)
    expect(hasPendingThemeLink(1000)).toBe(true)
    expect(takePendingThemeLink(2000)).toBe(payload)
    expect(takePendingThemeLink(2000)).toBeNull()
  })

  it('at start, moves the address and the router to Appearance without the fragment', async () => {
    const payload = await encodeThemePayload([DARK])
    navigate({ view: 'inbox' })
    history.replaceState(null, '', `/theme#t=${payload}`)
    const r = await render(<RouteProbe />)
    await openThemeLinkAtStart()
    expect(location.pathname).toBe('/settings/appearance/theme')
    expect(location.hash).toBe('')
    await waitFor(() => q('[data-route]')?.getAttribute('data-route') === 'settings/appearance/theme', 'the router on Appearance')
    expect(hasPendingThemeLink()).toBe(true)
    await r.unmount()
  })

  it('a signed-in visitor with a waiting link is taken to Appearance; without one, nothing moves', async () => {
    navigate({ view: 'inbox' })
    await followPendingThemeLink()
    expect(location.pathname).not.toBe('/settings/appearance/theme')
    captureThemeLink({ pathname: '/theme', hash: '#t=1.abc' })
    await followPendingThemeLink()
    expect(location.pathname).toBe('/settings/appearance/theme')
  })

  it('without a theme fragment just opens Appearance; other paths are left alone', async () => {
    expect(captureThemeLink({ pathname: '/theme/', hash: '' })).toBe(true)
    expect(localStorage.getItem(PENDING_THEME_LINK)).toBeNull()
    expect(captureThemeLink({ pathname: '/themes', hash: '#t=1.abc' })).toBe(false)
    expect(captureThemeLink({ pathname: '/settings/appearance/theme', hash: '#t=1.abc' })).toBe(false)
    navigate({ view: 'inbox' })
    history.replaceState(null, '', '/themes#t=1.abc')
    await openThemeLinkAtStart()
    expect(location.pathname).toBe('/themes')
  })

  it('a link older than an hour is dropped', () => {
    captureThemeLink({ pathname: '/theme', hash: '#t=1.abc' }, 0)
    expect(hasPendingThemeLink(PENDING_THEME_LINK_MS + 1)).toBe(false)
    expect(takePendingThemeLink(PENDING_THEME_LINK_MS + 1)).toBeNull()
    expect(localStorage.getItem(PENDING_THEME_LINK)).toBeNull()
  })

  it('opens in the Add theme sheet on Appearance once signed in, offline included, and never sends the payload', async () => {
    const payload = await encodeThemePayload([DARK])
    captureThemeLink({ pathname: '/theme', hash: `#t=${payload}` })
    // Signed out, the visitor signs in (or comes back from an identity provider): the link waits on the device.
    expect(hasPendingThemeLink()).toBe(true)
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
    navigate({ view: 'settings', section: 'appearance', page: 'theme' })
    const r = await render(<AppearanceSection />)
    await waitFor(() => !!q('[data-add-theme="dark"]'), 'the sheet')
    expect(q('[data-add-theme="dark"]')!.textContent).toContain('Harbour Dark')
    expect(hasPendingThemeLink()).toBe(false)
    expect(bodies.some((b) => b.includes(payload.slice(2, 40)))).toBe(false)
    await r.unmount()
  })

  it('a damaged link says so on Appearance and writes nothing', async () => {
    const payload = await encodeThemePayload([DARK])
    captureThemeLink({ pathname: '/theme', hash: `#t=${payload.slice(0, 30)}` })
    navigate({ view: 'settings', section: 'appearance', page: 'theme' })
    const r = await render(<AppearanceSection />)
    await waitFor(() => document.body.textContent!.includes('The theme link is incomplete.'), 'the message')
    expect(await db.outbox.count()).toBe(0)
    await r.unmount()
  })
})
