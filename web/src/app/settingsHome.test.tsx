// @vitest-environment happy-dom
// Settings home & Needs attention strip (OpenSpec change settings-rethink, tasks 3.2 & 3.3).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../lib/types'
import { click, render } from '../ui/test-utils'
import { SettingsHome } from './SettingsHome'
import { SettingsView } from './SettingsView'

const owner: User = { id: 'u1', email: 'owner@example.com', name: 'Owner', role: 'owner', createdAt: 1 }
const member: User = { id: 'u2', email: 'sam@example.com', name: 'Sam', role: 'member', createdAt: 1 }

beforeEach(() => {
  history.replaceState(null, '', '/settings')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('SettingsHome', () => {
  it('lists items needing attention when online and links to their rows', async () => {
    const r = await render(
      <SettingsHome user={owner} onlineOverride={true} stateOverride={{ outgoingEmailOff: true, mfaOff: true }} />,
    )
    expect(r.container.querySelector('[data-settings-attention]')).not.toBeNull()
    expect(r.container.querySelector('[data-attention-item="outgoing-email"]')).not.toBeNull()
    expect(r.container.querySelector('[data-attention-item="mfa"]')).not.toBeNull()
    expect(r.container.querySelectorAll('[data-settings-home-group]').length).toBe(5)
    await click(r.container.querySelector('[data-attention-item="outgoing-email"]')!)
    expect(location.pathname).toBe('/settings/server/outgoing-email')
    await r.unmount()
  })

  it('hides the Needs attention strip when there are no items', async () => {
    const r = await render(<SettingsHome user={member} onlineOverride={true} stateOverride={{}} />)
    expect(r.container.querySelector('[data-settings-attention]')).toBeNull()
    expect(r.container.querySelectorAll('[data-settings-home-group]').length).toBe(4)
    await r.unmount()
  })

  it('hides the Needs attention strip offline while keeping group cards', async () => {
    const r = await render(
      <SettingsHome user={owner} onlineOverride={false} stateOverride={{ outgoingEmailOff: true, mfaOff: true }} />,
    )
    expect(r.container.querySelector('[data-settings-attention]')).toBeNull()
    expect(r.container.querySelectorAll('[data-settings-home-group]').length).toBe(5)
    await r.unmount()
  })

  it('renders SettingsHome at /settings on wide screens and SettingsList on narrow screens', async () => {
    const origMatchMedia = window.matchMedia
    try {
      window.matchMedia = vi.fn().mockImplementation((q: string) => ({
        matches: q.includes('64rem'), media: q,
        addEventListener: () => {}, removeEventListener: () => {},
        addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia
      const wide = await render(<SettingsView user={owner} onLogout={() => {}} />)
      expect(wide.container.querySelector('[data-settings-home]')).not.toBeNull()
      expect(location.pathname).toBe('/settings')
      await wide.unmount()

      window.matchMedia = vi.fn().mockImplementation((q: string) => ({
        matches: false, media: q,
        addEventListener: () => {}, removeEventListener: () => {},
        addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia
      const narrow = await render(<SettingsView user={owner} onLogout={() => {}} />)
      expect(narrow.container.querySelector('[data-settings-overview]')).not.toBeNull()
      await narrow.unmount()
    } finally {
      window.matchMedia = origMatchMedia
    }
  })

  it('the breadcrumb\'s Settings opens the Settings home (settings-wide-navigation D1)', async () => {
    const origMatchMedia = window.matchMedia
    try {
      window.matchMedia = vi.fn().mockImplementation((q: string) => ({
        matches: q.includes('min-width'), media: q,
        addEventListener: () => {}, removeEventListener: () => {},
        addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia
      history.replaceState(null, '', '/settings/notifications')
      const r = await render(<SettingsView user={owner} onLogout={() => {}} section="notifications" />)
      const crumb = r.container.querySelector<HTMLAnchorElement>('[data-settings-crumb] a')!
      expect(crumb.getAttribute('href')).toBe('/settings')
      await click(crumb)
      expect(location.pathname).toBe('/settings')
      await r.unmount()
    } finally {
      window.matchMedia = origMatchMedia
    }
  })
})
