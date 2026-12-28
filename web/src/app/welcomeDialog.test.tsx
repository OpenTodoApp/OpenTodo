// @vitest-environment happy-dom
// The owner's welcome note (OpenSpec change welcome-note), now opened only from
// Settings → About: the first-run setup's last step replaced its first opening
// (full-page-setup D5; firstRun.test.tsx covers that).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The note waits for the device's first sync; here every device has synced unless a test says otherwise.
const syncState = vi.hoisted(() => ({ lastSyncedAt: 1 as number | null }))
vi.mock('../lib/sync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/sync')>()),
  useSyncStatus: () => ({ state: 'idle', pending: 0, lastSyncedAt: syncState.lastSyncedAt, error: null, live: false, rejected: null }),
}))
import { db } from '../lib/db'
import { setDemo } from '../lib/demo'
import { resetDeviceId } from '../lib/ops'
import { setWelcomeSeen, USER_PREFS_ID } from '../lib/userPrefs'
import type { User } from '../lib/types'
import { click, mockFetch, render, waitFor } from '../ui/test-utils'
import { AboutSection, DOCS_URL, WEBSITE_URL } from './AboutSection'
import { COFFEE_URL, DISCORD_URL, ISSUES_URL, REPO_URL, SPONSORS_URL, X_URL } from './WelcomeDialog'
import { WelcomeNote } from './WelcomeNote'

const owner: User = { id: 'u1', email: 'ada@example.com', name: 'Ada', role: 'owner', createdAt: Date.now() - 60_000 }
const member: User = { ...owner, id: 'u2', role: 'member' }

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  setDemo(null)
})
afterEach(() => { setDemo(null) })

const dialog = () => document.querySelector('[data-testid="welcome"]')

describe('welcome note', () => {
  it('has the issue, Discord, star and coffee links, all opening a new tab', async () => {
    const r = await render(<WelcomeNote onClose={() => {}} />)
    await waitFor(() => dialog() !== null)
    expect(dialog()!.textContent).toContain('Thanks for installing OpenTodo')
    const hrefs = [...dialog()!.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual([ISSUES_URL, DISCORD_URL, REPO_URL, COFFEE_URL, SPONSORS_URL])
    for (const a of dialog()!.querySelectorAll('a')) {
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toContain('noopener')
    }
    await r.unmount()
  })
})

describe('Settings → About', () => {
  beforeEach(() => mockFetch((method, path) => (method === 'GET' && path === '/api/v1/auth/status' ? { version: 'v0.7.2', authenticated: true } : path === '/api/v1/supporter' ? { account: '' } : undefined)))
  afterEach(() => vi.unstubAllGlobals())
  const links = () => Object.fromEntries([...document.querySelectorAll<HTMLAnchorElement>('[data-about-link]')].map((a) => [a.dataset.aboutLink, a.getAttribute('href')]))

  it('lists Help, the docs, the website, Discord, X, the source and the coffee button for everyone, and opens feedback; no welcome row for a member', async () => {
    const r = await render(<AboutSection user={member} />)
    await waitFor(() => document.querySelectorAll('[data-about-link]').length > 0, 'the links')
    expect(links()).toEqual({ docs: DOCS_URL, website: WEBSITE_URL, discord: DISCORD_URL, x: X_URL, source: REPO_URL })
    expect(document.querySelector('[data-about-feedback]')).not.toBeNull()
    for (const a of document.querySelectorAll('[data-about-link]')) expect(a.getAttribute('target')).toBe('_blank')
    // Without the supporter page (supporting-member) the two plain links stay.
    await waitFor(() => !!document.querySelector('[data-welcome-coffee]'), 'the support links')
    expect(document.querySelector('[data-welcome-coffee]')!.getAttribute('href')).toBe(COFFEE_URL)
    expect(document.querySelector('[data-welcome-sponsors]')!.getAttribute('href')).toBe(SPONSORS_URL)
    expect(document.querySelector('[data-about-help]')).not.toBeNull()
    expect(document.querySelector('[data-about-welcome]')).toBeNull()
    await waitFor(() => document.body.textContent!.includes('OpenTodo v0.7.2'))
    await r.unmount()
  })

  it('lets the owner show the welcome note again, without changing the stored choice', async () => {
    await setWelcomeSeen()
    const r = await render(<AboutSection user={owner} />)
    await waitFor(() => !!document.querySelector('[data-about-welcome]'), 'the welcome row')
    await click(document.querySelector<HTMLElement>('[data-about-welcome]')!)
    await waitFor(() => dialog() !== null)
    await click(document.querySelector<HTMLElement>('[data-welcome-close]')!)
    await waitFor(() => dialog() === null)
    expect((await db.userPrefs.get(USER_PREFS_ID))?.welcome).toBe('seen')
    await r.unmount()
  })
})
