// @vitest-environment happy-dom
// One Settings layout (OpenSpec change ux-overhaul, settings-navigation "Settings
// overview" and "Section page layout"): the list is the left column from 1024 px
// with the first section open at /settings, the whole screen below it with a back
// action on section pages; focus moves to the heading on navigation.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { closeHelp, useHelpRequest } from '../lib/helpRequest'
import type { User } from '../lib/types'
import { click, render, type, minWidthPx, waitFor } from '../ui/test-utils'
import { HelpPanel } from './help/HelpPanel'
import { navigate } from './router'
import { SettingsView } from './SettingsView'
import { emptyDraft, WebhooksView, type WebhookDraft } from './WebhooksPanel'

vi.mock('./SsoPanel', async (orig) => ({ ...(await orig<typeof import('./SsoPanel')>()), SsoPanel: () => <div /> }))

const member: User = { id: 'u1', email: 'sam@example.com', name: 'Sam', role: 'member', createdAt: 1 }
/** The viewport width the media queries see. */
let width = 1280
const original = window.matchMedia

beforeEach(() => {
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= width, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  history.replaceState(null, '', '/settings')
  window.dispatchEvent(new PopStateEvent('popstate'))
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { window.matchMedia = original; vi.restoreAllMocks(); vi.unstubAllGlobals() })


describe('from 1024 px', () => {
  it('/settings opens the Settings home beside the list and keeps the address', async () => {
    width = 1280
    const r = await render(<SettingsView user={member} onLogout={() => {}} />)
    await waitFor(() => r.container.querySelector('[data-settings-section]')?.getAttribute('data-settings-section') === 'home', 'Settings home open')
    expect(r.container.querySelector('[data-settings-home="true"]')).not.toBeNull()
    expect(r.container.querySelector('aside [data-settings-list]')).toBeTruthy()
    expect(r.container.querySelector('aside a[aria-current="page"]')).toBeNull()
    expect(location.pathname).toBe('/settings')
    await r.unmount()
  })

  it('the list column has group headings for assistive technology, in the stated order', async () => {
    width = 1280
    const r = await render(<SettingsView user={member} onLogout={() => {}} section="general" />)
    await waitFor(() => !!r.container.querySelector('aside h2'), 'the list column')
    const aside = r.container.querySelector('aside')!
    expect([...aside.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['You', 'Your day', 'Extras', 'Together and connected'])
    expect([...aside.querySelectorAll('section[aria-labelledby] a[data-settings-link]')].map((a) => a.getAttribute('data-settings-link')))
      .toEqual(['account', 'appearance', 'today', 'general', 'notifications', 'capture', 'features', 'workspaces', 'ai', 'integrations', 'data'])
    await r.unmount()
  })

  // OpenSpec change ai-settings-clarity, ai-settings "AI overview": the AI section opens its overview at every width.
  it('opens the AI overview at 1280 px and keeps the address; a moved page shows its new address', async () => {
    width = 1280
    history.replaceState(null, '', '/settings/ai')
    const r = await render(<SettingsView user={member} onLogout={() => {}} section="ai" />)
    await waitFor(() => !!r.container.querySelector('[data-settings-overview-list="ai"]'), 'the AI overview')
    expect([...r.container.querySelectorAll('[data-settings-overview-list] [data-settings-subpage]')].map((a) => a.getAttribute('data-settings-subpage')))
      .toEqual(['assistant', 'apps', 'agents', 'routines'])
    expect(location.pathname).toBe('/settings/ai')
    await r.unmount()
    history.replaceState(null, '', '/settings/ai/mcp')
    const m = await render(<SettingsView user={member} onLogout={() => {}} section="ai" page="apps" />)
    await waitFor(() => location.pathname === '/settings/ai/apps', 'the new address')
    await m.unmount()
    navigate({ view: 'settings' })
  })

  // OpenSpec settings-tree: the open section's sub-pages sit under its row in the pane.
  it('lists the open section\'s sub-pages under its row, marks the current one, and jumps between them', async () => {
    width = 1280
    history.replaceState(null, '', '/settings/integrations/webhooks')
    window.dispatchEvent(new PopStateEvent('popstate'))
    const r = await render(<SettingsView user={member} onLogout={() => {}} section="integrations" page="webhooks" />)
    await waitFor(() => !!r.container.querySelector('aside [data-settings-pane-page="webhooks"]'), 'the pane pages')
    const aside = r.container.querySelector('aside')!
    const pane = [...aside.querySelectorAll<HTMLAnchorElement>('[data-settings-pane-pages="integrations"] a[data-settings-pane-page]')]
    expect(pane.map((a) => a.getAttribute('data-settings-pane-page'))).toEqual(['calendars', 'issues', 'webhooks', 'your-apps', 'app-links', 'tokens'])
    expect(pane.find((a) => a.getAttribute('data-settings-pane-page') === 'webhooks')?.getAttribute('aria-current')).toBe('page')
    expect(aside.querySelector('a[data-settings-link="integrations"]')?.getAttribute('aria-current')).toBe('true')
    // Only the open section lists its pages.
    expect(aside.querySelectorAll('[data-settings-pane-pages]')).toHaveLength(1)
    expect(pane.find((a) => a.getAttribute('data-settings-pane-page') === 'app-links')?.getAttribute('href')).toBe('/settings/integrations/app-links')
    await click(pane.find((a) => a.getAttribute('data-settings-pane-page') === 'app-links')!)
    expect(location.pathname).toBe('/settings/integrations/app-links')
    await r.unmount()
    navigate({ view: 'settings' })
  })

  it('a section without sub-pages lists nothing under its row', async () => {
    width = 1280
    history.replaceState(null, '', '/settings/workspaces')
    window.dispatchEvent(new PopStateEvent('popstate'))
    const r = await render(<SettingsView user={member} onLogout={() => {}} section="workspaces" />)
    await waitFor(() => !!r.container.querySelector('aside a[data-settings-link="workspaces"]'), 'the pane')
    expect(r.container.querySelectorAll('aside [data-settings-pane-pages]')).toHaveLength(0)
    await r.unmount()
    navigate({ view: 'settings' })
  })

  it('a section the viewer sees as one page lists nothing under its row', async () => {
    width = 1280
    const admin: User = { ...member, id: 'a1', role: 'admin' }
    history.replaceState(null, '', '/settings/people')
    window.dispatchEvent(new PopStateEvent('popstate'))
    const r = await render(<SettingsView user={admin} onLogout={() => {}} section="people" />)
    await waitFor(() => !!r.container.querySelector('aside a[data-settings-link="people"]'), 'the pane')
    expect(r.container.querySelectorAll('aside [data-settings-pane-pages]')).toHaveLength(0)
    await r.unmount()
    navigate({ view: 'settings' })
  })

  it('below 1024 px the section list lists no sub-pages', async () => {
    width = 800
    history.replaceState(null, '', '/settings')
    window.dispatchEvent(new PopStateEvent('popstate'))
    const r = await render(<SettingsView user={member} onLogout={() => {}} />)
    await waitFor(() => !!r.container.querySelector('[data-settings-overview]'), 'the list')
    expect(r.container.querySelectorAll('[data-settings-pane-pages]')).toHaveLength(0)
    await r.unmount()
  })
})

describe('below 1024 px', () => {
  it('/settings is the list alone; an entry opens its section as a page with a back action, and focus lands on the heading', async () => {
    // A tablet: one column, the header renders its own row with the back action.
    width = 800
    const r = await render(<SettingsView user={member} onLogout={() => {}} />)
    await waitFor(() => !!r.container.querySelector('[data-settings-overview]'), 'the list')
    expect(r.container.querySelector('[data-settings-overview]')).toBeTruthy()
    expect(r.container.querySelector('[data-settings-section]')).toBeNull()
    expect(location.pathname).toBe('/settings')
    const entries = [...r.container.querySelectorAll<HTMLAnchorElement>('a[data-settings-link]')]
    expect(entries.map((a) => a.getAttribute('data-settings-link'))).toEqual(['account', 'appearance', 'today', 'general', 'notifications', 'capture', 'features', 'workspaces', 'ai', 'integrations', 'data', 'about'])
    // The section rows are tall; About is a link in the footer line (settings-regroup D1).
    expect(entries.filter((a) => a.getAttribute('data-settings-link') !== 'about').every((a) => /min-h-14/.test(a.className))).toBe(true)

    await click(entries.find((a) => a.getAttribute('data-settings-link') === 'capture')!)
    expect(location.pathname).toBe('/settings/capture')
    await r.rerender(<SettingsView user={member} onLogout={() => {}} section="capture" />)
    await waitFor(() => r.container.querySelector('[data-settings-section]')?.getAttribute('data-settings-section') === 'capture' && document.activeElement?.textContent === 'Capture', 'Capture open with focus on its heading')
    expect(r.container.querySelector('[data-settings-section]')?.getAttribute('data-settings-section')).toBe('capture')
    expect(r.container.querySelector('aside')).toBeNull()
    expect(r.container.querySelector('[data-page-back]')?.getAttribute('href')).toBe('/settings')
    expect(document.activeElement?.textContent).toBe('Capture')
    await r.unmount()
  })

  it('each level is its own page: an overview row opens the sub-page, whose back action returns to the overview and its row', async () => {
    // A tablet: the header renders its own row with the back action (below 768 px the shell's bar carries it).
    width = 800
    history.replaceState(null, '', '/settings/capture')
    window.dispatchEvent(new PopStateEvent('popstate'))
    const r = await render(<SettingsView user={member} onLogout={() => {}} section="capture" />)
    await waitFor(() => r.container.querySelectorAll('a[data-settings-subpage]').length > 0, 'the Capture pages')
    const rows = [...r.container.querySelectorAll<HTMLAnchorElement>('a[data-settings-subpage]')]
    expect(rows.map((a) => a.getAttribute('data-settings-subpage'))).toEqual(['quick-add', 'voice', 'browser', 'email'])
    expect(rows.every((a) => /min-h-11/.test(a.className))).toBe(true)
    expect(r.container.querySelector('nav[aria-label="Capture"]')).toBeTruthy()
    await click(rows[1])
    expect(location.pathname).toBe('/settings/capture/voice')
    await r.rerender(<SettingsView user={member} onLogout={() => {}} section="capture" page="voice" />)
    await waitFor(() => r.container.querySelector('[data-settings-page]')?.getAttribute('data-settings-page') === 'voice' && !!r.container.querySelector('#voice-settings-heading'), 'the voice page')
    expect(r.container.querySelector('[data-settings-page]')?.getAttribute('data-settings-page')).toBe('voice')
    expect(r.container.querySelector('#voice-settings-heading')).toBeTruthy()
    expect(r.container.querySelector('#quick-add-heading')).toBeNull()
    const back = r.container.querySelector<HTMLAnchorElement>('[data-page-back]')!
    expect(back.getAttribute('href')).toBe('/settings/capture')
    expect(back.className).not.toMatch(/lg:hidden/)
    await click(back)
    expect(location.pathname).toBe('/settings/capture')
    await r.rerender(<SettingsView user={member} onLogout={() => {}} section="capture" />)
    await waitFor(() => document.activeElement?.getAttribute('data-settings-subpage') === 'voice')
    await r.unmount()
  })

  it('an unknown sub-page opens the section overview, replacing the address', async () => {
    width = 390
    history.replaceState(null, '', '/settings/integrations/nonsense')
    window.dispatchEvent(new PopStateEvent('popstate'))
    const r = await render(<SettingsView user={member} onLogout={() => {}} section="integrations" page="nonsense" />)
    await waitFor(() => location.pathname === '/settings/integrations')
    expect(r.container.querySelector('a[data-settings-subpage="webhooks"]')).toBeTruthy()
    await r.unmount()
    navigate({ view: 'settings' })
  })

  it('an unknown id opens the first section as a page', async () => {
    width = 390
    history.replaceState(null, '', '/settings/nonsense')
    window.dispatchEvent(new PopStateEvent('popstate'))
    const r = await render(<SettingsView user={member} onLogout={() => {}} />)
    await waitFor(() => location.pathname === '/settings/account')
    expect(r.container.querySelector('[data-settings-section]')?.getAttribute('data-settings-section')).toBe('account')
    // Below 768 px the title is the shell's phone bar; without it, focus lands on the page itself.
    expect(document.activeElement?.getAttribute('data-settings-section')).toBe('account')
    await r.unmount()
    navigate({ view: 'settings' })
  })
})

// settings-navigation "Learn more keeps the page" (settings-copy D3, task 2.4): the card's
// Learn more opens its guide section in the Shell's panel slot, on top of the section; the
// draft the user typed stays, and closing Help returns focus to the link.
describe('Learn more on a settings card', () => {
  const noop = () => {}
  /** The Webhooks card with its draft held in state, as WebhooksPanel holds it. */
  function Webhooks() {
    const [draft, setDraft] = useState<WebhookDraft | null>(emptyDraft())
    return (
      <WebhooksView isOwner={false} connected webhooks={[]} projects={[]} allowPrivate={null} busy={false} error={null} draft={draft} secret={null}
        testResults={{}} log={null} onDraftChange={setDraft} onSave={noop} onDismissSecret={noop} onToggleEnabled={noop} onTest={noop}
        onDelete={noop} onOpenLog={noop} onRefreshLog={noop} onRedeliver={noop} onPolicyChange={noop} />
    )
  }
  /** The Shell's help slot (Shell.tsx renders the same HelpPanel for a help request). */
  function HelpSlot() {
    const req = useHelpRequest()
    return req ? <HelpPanel key={req.screen} screen={req.screen} trigger={req.trigger} onClose={closeHelp} /> : null
  }

  it('opens the webhooks guide beside the card, keeps the typed address and returns focus to the link', async () => {
    const r = await render(<><Webhooks /><HelpSlot /></>)
    const url = document.querySelector<HTMLInputElement>('input[type="url"]')!
    await type(url, 'https://n8n.example.com/webhook/garden')
    const link = r.container.querySelector<HTMLButtonElement>('[data-testid="webhooks-panel"] [data-settings-line] [data-learn-more]')!
    expect(link.dataset.helpScreen).toBe('settings/webhooks')
    expect(link.getAttribute('aria-label')).toBe('Learn more: Webhooks')
    await click(link)
    await waitFor(() => !!document.querySelector('[data-help-panel]'))
    // The panel opens at the screen's section; the card and its draft are still there underneath.
    await waitFor(() => /Webhooks|Integrations/.test(document.querySelector('[data-help-panel]')?.textContent ?? ''))
    expect(document.querySelector<HTMLInputElement>('input[type="url"]')!.value).toBe('https://n8n.example.com/webhook/garden')
    expect(r.container.querySelector('[data-testid="webhooks-panel"]')).toBeTruthy()
    await click(document.querySelector('[data-help-panel] [data-overlay-close]')!)
    await waitFor(() => document.querySelector('[data-help-panel]') === null, 'the help panel closed')
    expect(document.querySelector('[data-help-panel]')).toBeNull()
    expect(document.activeElement).toBe(link)
    expect(document.querySelector<HTMLInputElement>('input[type="url"]')!.value).toBe('https://n8n.example.com/webhook/garden')
    await r.unmount()
  })
})

// settings-foundation D1/D2: the page head leads every page, on phones too, and a
// page with one section shows no heading of its own for it.
describe('page head (settings-foundation)', () => {
  const lead = () => document.querySelector('[data-settings-page-head] [data-settings-lead]')?.textContent ?? ''
  const visibleHeadings = () => [...document.querySelectorAll('[data-settings-card]:not([data-settings-bare]) h2')].map((h) => h.textContent)

  it('leads a one-section sub-page with its section line and hides the repeated heading', async () => {
    width = 1280
    const r = await render(<SettingsView user={member} onLogout={() => {}} section="integrations" page="webhooks" />)
    await waitFor(() => !!document.querySelector('[data-settings-bare]'), 'the webhooks section gave up its heading')
    expect(lead()).toMatch(/endpoint|request/i)
    expect(visibleHeadings()).not.toContain('Webhooks')
    // The heading stays for assistive technology.
    expect(document.querySelector('[data-settings-bare] h2')?.textContent).toBe('Webhooks')
    await r.unmount()
  })

  it('shows the lead line on a phone, where the title is in the header', async () => {
    width = 390
    const r = await render(<SettingsView user={member} onLogout={() => {}} section="capture" page="voice" />)
    await waitFor(() => lead().length > 0, 'the lead line')
    expect(document.querySelector('[data-settings-page-head] .text-h1')).toBeNull()
    expect(document.querySelector('[data-settings-scope="device"]')?.textContent).toContain('This device only')
    await r.unmount()
    width = 1280
  })
})
