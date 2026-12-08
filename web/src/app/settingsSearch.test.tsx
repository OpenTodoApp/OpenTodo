// @vitest-environment happy-dom
// Settings search (OpenSpec change ux-overhaul, settings-navigation "Settings
// search"; settings-subpages): rows under their section, Enter opens the
// sub-page that holds the row with the row focused and tinted, and the command
// palette reads the same index.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../lib/types'
import { click, flush, key, render, type, waitFor } from '../ui/test-utils'
import { buildEntries } from './palette'
import { routePath } from './router'
import { searchSettingsRanked, takeSettingsFocus, visibleEntries } from './settingsIndex'
import { SettingsList, SettingsView } from './SettingsView'

const member: User = { id: 'u1', email: 'sam@example.com', name: 'Sam', role: 'member', createdAt: 1 }
const owner: User = { ...member, id: 'u3', role: 'owner' }

beforeEach(() => {
  history.replaceState(null, '', '/settings')
  window.dispatchEvent(new PopStateEvent('popstate'))
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  takeSettingsFocus()
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('index', () => {
  it('finds how tasks open under Appearance → Task details (task-side-panel)', () => {
    for (const q of ['side panel', 'open tasks']) {
      expect(searchSettingsRanked(q, member)[0].entry).toMatchObject({ section: 'appearance', page: 'task-details', label: 'Open tasks', anchor: 'task-details-heading' })
    }
  })

  it('finds rows by label, description and keywords, ranked with "Week starts on" first for "week"', () => {
    const hits = searchSettingsRanked('week', member)
    expect(hits[0].section.id).toBe('language')
    expect(hits[0].entry.label).toBe('Week starts on')
    expect(searchSettingsRanked('passkey', member)[0].entry).toMatchObject({ section: 'account', page: 'security', label: 'Passkeys', anchor: 'security-heading' })
    expect(searchSettingsRanked('2fa', member).map((h) => h.entry.label)).toContain('Two-factor authentication')
    expect(searchSettingsRanked('', member)).toEqual([])
  })

  it('"discord" and "community" list the About › Community row (discord-community)', () => {
    for (const q of ['discord', 'community']) {
      const entries = searchSettingsRanked(q, member).map((h) => h.entry)
      expect(entries).toContainEqual(expect.objectContaining({ section: 'about', label: 'Community', anchor: 'about-community' }))
    }
  })

  it('"twitter" lists the About › Follow on X row (x-account-link)', () => {
    const entries = searchSettingsRanked('twitter', member).map((h) => h.entry)
    expect(entries).toContainEqual(expect.objectContaining({ section: 'about', label: 'Follow on X', anchor: 'about-x' }))
  })

  it('"news" and "changelog" list the About › What\'s new card (whats-new)', () => {
    for (const q of ['news', 'changelog']) {
      const entries = searchSettingsRanked(q, member).map((h) => h.entry)
      expect(entries).toContainEqual(expect.objectContaining({ section: 'about', label: "What's new", anchor: 'about-whats-new' }))
    }
  })

  it('"formatting" and "toolbar" list the Formatting button row on General → Features (settings-rethink)', () => {
    for (const q of ['formatting', 'toolbar']) {
      const entries = searchSettingsRanked(q, member).map((h) => h.entry)
      expect(entries).toContainEqual(expect.objectContaining({ section: 'general', page: 'features', label: 'Formatting button', anchor: 'formatting-button' }))
    }
  })

  it('shows a row only to the roles that see its section and the row itself', () => {
    const labels = (u: User) => visibleEntries(u).map((e) => e.label)
    expect(labels(member)).not.toContain('Users')
    expect(labels(member)).not.toContain('Backups')
    expect(labels(owner)).toEqual(expect.arrayContaining(['Users', 'Single sign-on', 'Backups', 'Audit log']))
    expect(searchSettingsRanked('audit', member)).toEqual([])
    expect(visibleEntries(owner).every((e) => e.anchor && e.label)).toBe(true)
  })
})

describe('search field', () => {
  it('"week" lists Week starts on under Language and region; Enter opens it with that row focused and tinted', async () => {
    const r = await render(<SettingsList user={member} />)
    const field = r.container.querySelector<HTMLInputElement>('input[aria-label="Search settings"]')!
    await type(field, 'week')
    await waitFor(() => !!r.container.querySelector('[data-settings-result="language:date-time-heading"]'), 'the week result')
    const results = r.container.querySelector('[data-settings-results]')!
    expect(results.textContent).toContain('Language and region')
    expect(results.querySelector('[data-settings-result="language:date-time-heading"]')?.textContent).toContain('Week starts on')
    await key(field, 'Enter')
    // Enter submits the search form.
    await flush()
    field.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await waitFor(() => location.pathname === '/settings/language/date-time', 'the result opened')
    expect(location.pathname).toBe('/settings/language/date-time')
    await r.unmount()

    // The section page focuses the row the search asked for and tints its card.
    const page = await render(<SettingsView user={member} onLogout={() => {}} section="language" page="date-time" />)
    await waitFor(() => document.activeElement?.id === 'date-time-heading', 'focus on the row the search asked for')
    expect(document.activeElement?.id).toBe('date-time-heading')
    expect(document.activeElement?.closest('[data-settings-card]')?.getAttribute('data-settings-highlight')).toBe('on')
    await page.unmount()
  })

  it('a result on a sub-page opens that sub-page', async () => {
    const r = await render(<SettingsList user={member} />)
    await type(r.container.querySelector<HTMLInputElement>('input[aria-label="Search settings"]')!, 'webhook')
    await waitFor(() => !!r.container.querySelector('[data-settings-result="integrations:webhooks-heading"]'), 'the webhook result')
    const link = r.container.querySelector<HTMLAnchorElement>('[data-settings-result="integrations:webhooks-heading"]')!
    expect(link.getAttribute('href')).toBe('/settings/integrations/webhooks')
    await click(link)
    expect(location.pathname).toBe('/settings/integrations/webhooks')
    expect(takeSettingsFocus()).toBe('webhooks-heading')
    await r.unmount()
  })

  it('a result link opens its section by click too', async () => {
    const r = await render(<SettingsList user={member} />)
    await type(r.container.querySelector<HTMLInputElement>('input[aria-label="Search settings"]')!, 'vim')
    await waitFor(() => !!r.container.querySelector('[data-settings-result="general:keyboard-heading"]'), 'the vim result')
    await click(r.container.querySelector('[data-settings-result="general:keyboard-heading"]')!)
    expect(location.pathname).toBe('/settings/general/keyboard')
    expect(takeSettingsFocus()).toBe('keyboard-heading')
    await r.unmount()
  })
  it('shows empty state with four suggestions for "zzz" and clicking a suggestion shows results', async () => {
    const r = await render(<SettingsList user={owner} />)
    const field = r.container.querySelector<HTMLInputElement>('input[aria-label="Search settings"]')!
    await type(field, 'zzz')
    await waitFor(() => !!r.container.querySelector('[data-settings-suggestions]'), 'suggestions')
    expect(r.container.querySelector('[data-settings-results]')?.textContent).toContain('No setting matches')
    const suggestions = [...r.container.querySelectorAll<HTMLButtonElement>('[data-settings-suggestion]')]
    expect(suggestions.map((b) => b.textContent)).toEqual(['time zone', 'password', 'backup', 'notifications'])
    await click(suggestions[1])
    await waitFor(() => !!r.container.querySelector('[data-settings-result="account:password-heading"]'), 'password result')
    await r.unmount()
  })

  it('supports Up, Down, Enter and Escape in results', async () => {
    const r = await render(<SettingsList user={owner} />)
    const field = r.container.querySelector<HTMLInputElement>('input[aria-label="Search settings"]')!
    await type(field, 'week')
    await waitFor(() => r.container.querySelectorAll('[data-settings-result]').length >= 2, 'multiple results')
    expect(r.container.querySelector('[data-settings-result-index="0"]')?.getAttribute('data-active')).toBe('true')
    await key(field, 'ArrowDown')
    expect(r.container.querySelector('[data-settings-result-index="1"]')?.getAttribute('data-active')).toBe('true')
    await key(field, 'ArrowUp')
    expect(r.container.querySelector('[data-settings-result-index="0"]')?.getAttribute('data-active')).toBe('true')
    await key(field, 'Escape')
    expect(field.value).toBe('')
    expect(r.container.querySelector('[data-settings-results]')).toBeNull()
    await r.unmount()
  })

  it('replaces main page content with full-width results on wide screens while keeping the pane', async () => {
    const origMatchMedia = window.matchMedia
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({
      matches: q.includes('64rem'),
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
    try {
      const r = await render(<SettingsView user={owner} onLogout={() => {}} section="general" />)
      const field = r.container.querySelector<HTMLInputElement>('input[aria-label="Search settings"]')!
      await type(field, 'backup')
      await waitFor(() => !!r.container.querySelector('[data-settings-width] [data-settings-results]'), 'main pane results')
      expect(r.container.querySelector('[data-settings-pane] [data-settings-results]')).toBeNull()
      expect(r.container.querySelector('[data-settings-pane] [data-settings-link="general"]')).not.toBeNull()
      expect(r.container.querySelector('[data-settings-page-head]')).toBeNull()
      await r.unmount()
    } finally {
      window.matchMedia = origMatchMedia
    }
  })
})

describe('palette', () => {
  it('"passkey" lists Settings › Account › Security › Passkeys and opens Account → Security at the passkeys row', () => {
    const entries = buildEntries({ tasks: [], projects: [], labels: [], views: [], user: member })
    const hit = entries.find((e) => e.label === 'Settings › Account › Security › Passkeys')!
    expect(hit).toBeDefined()
    expect(hit.kind).toBe('settings')
    expect(hit.keywords).toContain('passkey')
    hit.run()
    expect(location.pathname).toBe(routePath({ view: 'settings', section: 'account', page: 'security' }))
    expect(takeSettingsFocus()).toBe('security-heading')
    // Sections themselves stay listed, and owner-only rows need the owner.
    expect(entries.some((e) => e.label === 'Settings: Account')).toBe(true)
    expect(entries.some((e) => e.label === 'Settings › Server › Backups')).toBe(false)
    expect(entries.some((e) => e.label === 'Settings › Server › Outgoing email')).toBe(false)
    const ownerEntries = buildEntries({ tasks: [], projects: [], labels: [], views: [], user: owner })
    expect(ownerEntries.some((e) => e.label === 'Settings › Server › Backups')).toBe(true)
    expect(ownerEntries.some((e) => e.label === 'Settings › Server › Outgoing email')).toBe(true)
  })
})
