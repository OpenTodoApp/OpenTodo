// @vitest-environment happy-dom
// Generated settings index & ranking tests (OpenSpec change settings-rethink).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { publishEncryption } from '../lib/e2ee'
import type { OpenTodoShell } from '../lib/shell'
import { SETTINGS_COPY, SETTINGS_SEARCH_SUGGESTIONS, type CardCopyEntry, type SettingsCopyId } from '../lib/settingsCopy'
import type { User } from '../lib/types'
import { setFrameState } from './nativeFrame'
import { CARD_LOCATIONS, searchSettingsRanked, visibleEntries } from './settingsIndex'
import { SETTINGS_SECTIONS } from './settingsSections'

const owner: User = { id: 'u1', email: 'owner@example.com', name: 'Owner', role: 'owner', createdAt: 1 }
const member: User = { id: 'u2', email: 'member@example.com', name: 'Member', role: 'member', createdAt: 1 }

/** Returns every copy row that has no valid section/page/anchor in the index. */
export function indexProblems(entries = visibleEntries(owner)): string[] {
  const problems: string[] = []
  const bySection = new Map(SETTINGS_SECTIONS.map((s) => [s.id, s]))
  for (const e of entries) {
    const sec = bySection.get(e.section)
    if (!sec) { problems.push(`${e.cardId}${e.rowKey ? `.${e.rowKey}` : ''}: unknown section ${e.section}`); continue }
    if (!e.anchor) problems.push(`${e.cardId}${e.rowKey ? `.${e.rowKey}` : ''}: missing anchor`)
    if (e.page && !sec.pages?.some((p) => p.id === e.page)) {
      problems.push(`${e.cardId}${e.rowKey ? `.${e.rowKey}` : ''}: unknown page ${e.section}/${e.page}`)
    }
  }
  return problems
}

// Every device's ways at once: which of them a device has is fastestCapture.test.tsx's.
vi.mock('../lib/captureWays', async (load) => { const m = await load<typeof import('../lib/captureWays')>(); return { ...m, captureWays: () => m.CAPTURE_WAYS } })

/** The apps on an encrypted account, the one place with "Show decrypted task titles" (encrypted-reminder-titles). */
function inApp(encrypted: boolean) {
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.24.0', capabilities: ['reminders'] } as OpenTodoShell
  publishEncryption({ enabled: encrypted, unlocked: encrypted })
}
afterEach(() => {
  delete window.opentodoShell
  publishEncryption({ enabled: false, unlocked: false })
})

// An app that offers the native frame, so its device rows are in the index (each test starts with module state reset).
beforeEach(() => setFrameState({ available: true, setting: true, hosted: true, insetBottom: 0 }))

describe('generated settings index', () => {
  it('maps every SETTINGS_COPY card and has a valid section, page and anchor for every entry', () => {
    for (const id of Object.keys(SETTINGS_COPY) as SettingsCopyId[]) {
      expect(id in CARD_LOCATIONS, `missing CARD_LOCATIONS entry for ${id}`).toBe(true)
    }
    expect(indexProblems()).toEqual([])
  })

  it('fails naming the row when an entry has no anchor', () => {
    const sample = visibleEntries(owner)[0]
    expect(indexProblems([{ ...sample, anchor: '' }])).toEqual([
      `${sample.cardId}${sample.rowKey ? `.${sample.rowKey}` : ''}: missing anchor`,
    ])
  })

  it('finds every settings copy row by its label', () => {
    inApp(true)
    for (const [id, raw] of Object.entries(SETTINGS_COPY)) {
      const loc = CARD_LOCATIONS[id as SettingsCopyId]
      if (!loc || loc.hosted === 'only') continue
      const card = raw as CardCopyEntry
      for (const [rowKey, row] of Object.entries(card.rows ?? {})) {
        const hits = searchSettingsRanked(row.label, owner)
        expect(
          hits.some((h) => h.entry.cardId === id && (h.entry.rowKey === rowKey || h.entry.label === row.label)),
          `row ${id}.${rowKey} ("${row.label}") should be found by its label`,
        ).toBe(true)
      }
    }
  })

  it('lists the titles switch of an encrypted account only there, and only in the apps', () => {
    const found = () => searchSettingsRanked('decrypted task titles', member).map((h) => `${h.path} › ${h.entry.label}`)
    expect(found()).toEqual([])
    publishEncryption({ enabled: true, unlocked: true })
    expect(found(), 'a browser names the task anyway').toEqual([])
    inApp(false)
    expect(found()).toEqual([])
    inApp(true)
    expect(found()).toEqual(['Notifications › Push notifications › Show decrypted task titles'])
  })

  it('leaves out Native screens where the page has no switch for it', () => {
    const native = (u: User) => searchSettingsRanked('Native screens', u).some((h) => h.entry.rowKey === 'nativeScreens')
    expect(native(owner)).toBe(true)
    setFrameState({ available: false, setting: false, hosted: false, insetBottom: 0 })
    expect(native(owner)).toBe(false)
  })

  it('matches every empty-state suggestion to at least one row', () => {
    for (const suggestion of SETTINGS_SEARCH_SUGGESTIONS) {
      expect(searchSettingsRanked(suggestion, owner).length, `suggestion "${suggestion}"`).toBeGreaterThan(0)
    }
  })
})

describe('settings search ranking', () => {
  it('reads About OpenTodo without the unfilled {version} (#4106)', () => {
    const about = visibleEntries(owner).find((e) => e.cardId === 'about' && !e.rowKey)!
    expect(about.description).toBe('Free and open source · no tracking, no telemetry.')
  })

  it('ranks "week" with "Week starts on" first', () => {
    const hits = searchSettingsRanked('week', member)
    expect(hits[0].entry.label).toBe('Week starts on')
    expect(hits[0].path).toBe('Account › Language and region')
  })

  it('finds Outgoing email for "smtp" for owner and hides it for member', () => {
    const ownerHits = searchSettingsRanked('smtp', owner)
    expect(ownerHits.some((h) => h.entry.cardId === 'outgoing-email' && h.path === 'Server › Outgoing email')).toBe(true)
    const memberHits = searchSettingsRanked('smtp', member)
    expect(memberHits.some((h) => h.entry.cardId === 'outgoing-email')).toBe(false)
  })

  it('ranks "two factor" with two-factor rows first', () => {
    const hits = searchSettingsRanked('two factor', owner)
    expect(hits.length).toBeGreaterThan(0)
    expect(hits[0].entry.cardId).toBe('mfa')
  })
})
