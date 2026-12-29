// @vitest-environment happy-dom
// Settings card anatomy (OpenSpec change ux-overhaul, settings-navigation "Panel
// cards and rows", design D6): every card is a SettingsSection with heading,
// description and rows; no button or help link in a card header, and no native
// select in a settings panel. A source lint, in the style of the token lint; the
// flat pages (precision-settings D3) are checked on the rendered pages.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../lib/types'
import { SettingRow, SettingsSection } from '../ui'
import { flush, render, minWidthPx, waitFor } from '../ui/test-utils'
import { SETTINGS_SECTION_IDS, type SettingsSectionId } from './router'
import { resolveSection, visiblePages } from './settingsSections'
import { SettingsView } from './SettingsView'

vi.mock('./SsoPanel', async (orig) => ({ ...(await orig<typeof import('./SsoPanel')>()), SsoPanel: () => <div /> }))

const sources = import.meta.glob<string>(['./**/*.tsx', '!./**/*.test.tsx', '!./**/*.stories.tsx'], { query: '?raw', import: 'default', eager: true })

/** Files that render settings cards. */
const panels = Object.entries(sources).filter(([, src]) => /<SettingsSection\b/.test(src))

describe('settings cards', () => {
  it('render cards through SettingsSection in a good number of files', () => {
    expect(panels.length).toBeGreaterThan(20)
  })

  it('put no action and no help link in a card header', () => {
    const offenders: string[] = []
    for (const [path, src] of panels) {
      for (const m of src.matchAll(/<SettingsSection\b[^>]*?(?:\sactions=|\shelpId=)/gs)) offenders.push(`${path}: ${m[0].slice(0, 60)}…`)
      if (/<HelpLink\b/.test(src)) offenders.push(`${path}: renders a help link; the page header carries Help`)
    }
    expect(offenders).toEqual([])
  })

  it('reach Help only through a card\'s Learn more (settings-copy D3)', () => {
    const offenders = panels.filter(([, src]) => /\bopenHelp\(|data-help-screen=/.test(src)).map(([path]) => path)
    expect(offenders).toEqual([])
  })

  it('use the design-system Select, never a native select, in settings panels', () => {
    const offenders = panels.filter(([, src]) => /<select\b/.test(src)).map(([path]) => path)
    expect(offenders).toEqual([])
  })

  it('mark the owner\'s switches on personal pages as applying to this server (settings-foundation D4)', () => {
    const owned = ['AssistantsPanel', 'CaldavPanel', 'NotificationChannels', 'CalendarFeedsPanel', 'CalendarSyncPanel', 'IssuesPanel', 'WebhooksPanel']
    const missing = owned.filter((name) => !/<SettingRow\b[^>]*\bscope=(?:"server"|\{p\.isOwner \? 'server' : undefined\})/s.test(sources[`./${name}.tsx`] ?? ''))
    expect(missing).toEqual([])
  })

  it('the primitive itself has no header slot for actions or help', () => {
    const primitive = import.meta.glob<string>('../ui/patterns/SettingsSection.tsx', { query: '?raw', import: 'default', eager: true })
    const src = Object.values(primitive)[0]
    expect(src).not.toMatch(/actions\??:/)
    expect(src).not.toMatch(/helpId/)
    expect(src).toMatch(/data-setting-status/)
  })
})

/** Sections of a rendered page drawn as a card surface, named by page and heading (precision-settings D3). */
function cardOffenders(page: string, root: ParentNode): string[] {
  return [...root.querySelectorAll('[data-settings-card]')]
    .filter((c) => /\b(shadow-1|rounded-card|bg-surface|bg-raised)\b/.test(c.className))
    .map((c) => `${page}: "${c.querySelector('h2, h3')?.textContent ?? '?'}" is drawn as a card`)
}

/**
 * The page head of a rendered page (settings-foundation D1, D2): a lead line, no
 * visible section heading equal to the page's title, and every visible switch row on
 * its label's line.
 */
function headOffenders(page: string, root: ParentNode): string[] {
  const out: string[] = []
  const title = root.querySelector('[data-settings-page-head] [aria-hidden="true"]')?.textContent?.trim()
  // people/sso renders a stub here (SsoPanel is mocked above), so it has no section to lead with.
  // A page with a preview (settings-see-and-try D3, D4) lets the preview say what it is for.
  if (page !== 'people/sso' && !root.querySelector('[data-settings-preview]') && !root.querySelector('[data-settings-page-head] [data-settings-lead]')?.textContent?.trim()) out.push(`${page}: no lead line`)
  for (const h of root.querySelectorAll('[data-settings-card]:not([data-settings-bare]) > div > h2')) {
    if (title && h.textContent?.trim() === title) out.push(`${page}: the section heading repeats the page title "${title}"`)
  }
  for (const row of root.querySelectorAll('[data-setting-row]:not([data-setting-inline])')) {
    const control = row.querySelector('[data-setting-control]')
    const onlySwitch = control && control.querySelectorAll('[role="switch"]').length === 1 && control.querySelectorAll('button:not([role="switch"]), input, select, a').length === 0
    if (onlySwitch) out.push(`${page}: a switch row "${row.querySelector('label, div')?.textContent?.slice(0, 40)}" stacks on phones`)
  }
  return out
}

describe('flat settings pages (precision-settings D3)', () => {
  const owner: User = { id: 'u1', email: 'ada@example.com', name: 'Ada', role: 'owner', createdAt: 1 }
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({
      matches: minWidthPx(q) <= 1280, media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('a section is a heading that outranks its rows (settings-foundation D3), its line and rows between hairlines, with no icon', async () => {
    const r = await render(
      <SettingsSection title="Backups" icon="archive" description="Snapshots of this server." learnMore="settings/server">
        <SettingRow label="Schedule" description="Every night." control={<button type="button">Change</button>} />
      </SettingsSection>,
    )
    const card = r.container.querySelector('[data-settings-card]')!
    expect(card.className).toBe('ui-settings-section')
    expect(card.querySelector('h2')!.className).toContain('text-body font-semibold text-strong')
    expect(card.querySelector('h2')!.className).not.toContain('text-muted')
    expect(card.querySelector('svg')).toBeNull()
    expect(card.querySelector('[data-setting-control]')!.parentElement!.parentElement!.className).toContain('rounded-card')
    expect(card.querySelector('[data-setting-control]')).not.toBeNull()
    await r.unmount()
  })

  it('a section drawn as a card is named with its page', async () => {
    const r = await render(<section data-settings-card className="rounded-card bg-surface shadow-1"><h2>Backups</h2></section>)
    expect(cardOffenders('server', r.container)).toEqual(['server: "Backups" is drawn as a card'])
    await r.unmount()
  })

  it('no rendered settings page draws a section as a card', async () => {
    const offenders: string[] = []
    let sections = 0
    // Every one-page section and every sub-page (settings-subpages).
    const pages: [SettingsSectionId, string | undefined][] = SETTINGS_SECTION_IDS.flatMap((id): [SettingsSectionId, string | undefined][] => {
      const s = resolveSection(owner, id)
      const subs = s ? visiblePages(owner, s) : []
      return subs.length ? subs.map((p): [SettingsSectionId, string] => [id, p.id]) : [[id, undefined]]
    })
    for (const [section, page] of pages) {
      const r = await render(<SettingsView user={owner} onLogout={() => {}} section={section} page={page} />)
      await waitFor(() => !!r.container.querySelector('[data-settings-section], [data-settings-page]'), `${page ? `${section}/${page}` : section} open`)
      await flush()
      const name = page ? `${section}/${page}` : section
      offenders.push(...cardOffenders(name, r.container))
      offenders.push(...headOffenders(name, r.container))
      sections += r.container.querySelectorAll('[data-settings-card]').length
      await r.unmount()
    }
    expect(offenders).toEqual([])
    expect(sections).toBeGreaterThan(20)
  })

  it('says once where a page applies, beside the title (settings-see-and-try D5), and a row that stays on this device says so', async () => {
    const chip = async (section: SettingsSectionId, page?: string) => {
      const r = await render(<SettingsView user={owner} onLogout={() => {}} section={section} page={page} />)
      await waitFor(() => !!r.container.querySelector('[data-settings-page-head]'), `${section} open`)
      await flush()
      const text = r.container.querySelector('[data-settings-scope]')?.textContent ?? ''
      const tags = [...r.container.querySelectorAll('[data-setting-row]')].filter((row) => row.textContent?.includes('This device')).length
      await r.unmount()
      return { text, tags }
    }
    const look = await chip('appearance')
    expect(look.text).toBe('On all your devices')
    expect(look.tags).toBeGreaterThan(0)
    const tasks = await chip('general')
    expect(tasks.text).toBe('On all your devices')
    expect(tasks.tags).toBeGreaterThanOrEqual(2)
    expect((await chip('capture', 'voice')).text).toBe('This device only')
    expect((await chip('server', 'branding')).text).toBe('Applies to everyone on this server')
  })
})
