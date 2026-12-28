// @vitest-environment happy-dom
// Hosted service (OpenSpec `multi-tenant-host`, design D4): the operator owns
// outgoing email, single sign-on, backups and attachment limits, so their
// panels and search rows are hidden; the owner gets "Download your data".
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setHosted } from '../lib/hosted'
import type { User } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import { ServerArchiveView } from './ServerArchivePanel'
import { visibleEntries } from './settingsIndex'
import { SettingsView } from './SettingsView'

const owner: User = { id: 'u1', email: 'owner@example.com', name: 'Owner', role: 'owner', createdAt: 1 }

beforeEach(() => {
  history.replaceState(null, '', '/settings/server')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  setHosted(false)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('hosted settings', () => {
  it('hides the operator rows from search and adds the download', () => {
    const labels = () => visibleEntries(owner).map((e) => e.label)
    expect(labels()).toEqual(expect.arrayContaining(['Backups', 'Outgoing email', 'Attachments', 'Single sign-on']))
    expect(labels()).not.toContain('Download your data')
    setHosted(true)
    expect(labels()).not.toEqual(expect.arrayContaining(['Backups']))
    for (const l of ['Backups', 'Outgoing email', 'Attachments', 'Single sign-on']) expect(labels()).not.toContain(l)
    expect(labels()).toContain('Download your data')
    expect(labels()).toContain('Audit log')
  })

  it('shows the archive download instead of the operator panels', async () => {
    setHosted(true)
    // From 1024 px the section opens on its first page, Download your data (settings-calm D1).
    const r = await render(<SettingsView user={owner} onLogout={() => {}} section="server" />)
    await waitFor(() => !!r.container.querySelector('[data-testid="server-archive"]'), 'the archive download')
    // The side list names Download your data and none of the operator's pages.
    expect([...r.container.querySelectorAll('[data-settings-pane-pages="server"] [data-settings-pane-page]')].map((a) => a.getAttribute('data-settings-pane-page')))
      .toEqual(['download', 'branding', 'defaults', 'automations', 'audit'])
    await r.unmount()
    for (const page of ['backups', 'outgoing-email', 'attachments']) {
      const p = await render(<SettingsView user={owner} onLogout={() => {}} section="server" page={page} />)
      await waitFor(() => !!p.container.querySelector('[data-settings-section]'), 'a page or the overview')
      // A page the server does not offer resolves to the first one it does (download), not to the operator's page.
      expect(p.container.querySelector('[data-settings-page]')?.getAttribute('data-settings-page')).toBe('download')
      await p.unmount()
    }
  })

  it('keeps a self-hosted server exactly as before', async () => {
    const r = await render(<SettingsView user={owner} onLogout={() => {}} section="server" page="attachments" />)
    await waitFor(() => !!r.container.querySelector('#attachments-settings-heading'), 'the attachments page')
    expect(r.container.querySelector('[data-testid="server-archive"]')).toBeNull()
    await r.unmount()
  })

  it('downloads on request, and only online', async () => {
    const onDownload = vi.fn()
    const r = await render(<ServerArchiveView online busy={false} error={null} onDownload={onDownload} />)
    const button = [...r.container.querySelectorAll('button')].find((b) => b.textContent?.includes('Download archive'))!
    await click(button)
    expect(onDownload).toHaveBeenCalledOnce()
    await r.unmount()
    const off = await render(<ServerArchiveView online={false} busy={false} error={null} onDownload={onDownload} />)
    expect([...off.container.querySelectorAll('button')].find((b) => b.textContent?.includes('Download archive'))?.disabled).toBe(true)
    expect(off.container.textContent).toContain('offline')
    await off.unmount()
  })

  // backups "Download a backup from the browser": a self-hosted owner gets the
  // same archive on Settings → Server → Backups, and sees whether it is encrypted.
  it('offers a self-hosted owner the download on the Backups page', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/v1/backups'
      ? new Response(JSON.stringify({ enabled: false, destination: 'local', encrypted: true, schedule: { frequency: 'off', time: '03:00', weekday: 0 }, running: null, nextRunAt: null, lastRun: null, history: [] }), { status: 200 })
      : new Response('{}', { status: 404 })))
    const r = await render(<SettingsView user={owner} onLogout={() => {}} section="server" page="backups" />)
    await waitFor(() => !!r.container.querySelector('[data-testid="backup-download"]'), 'the backup download')
    const card = r.container.querySelector('[data-testid="backup-download"]')!
    expect(card.textContent).toContain('sign-in data')
    await waitFor(() => !!card.textContent?.includes('Encrypted with your passphrase'), 'the encryption state')
    expect(r.container.querySelector('[data-testid="server-archive"]')).toBeNull()
    await r.unmount()
  })

  it('says when the download is not encrypted', async () => {
    const r = await render(<ServerArchiveView card="backup-download" encrypted={false} online busy={false} error={null} onDownload={() => {}} />)
    expect(r.container.textContent).toContain('Not encrypted')
    expect(r.container.textContent).toContain('Download a backup')
    await r.unmount()
  })
})
