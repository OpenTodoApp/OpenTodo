// @vitest-environment happy-dom
// Settings → Features (OpenSpec changes settings-rethink, settings-features-section).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../lib/api'
import { db, useDatabase } from '../lib/db'
import { setHabitsOn } from '../lib/habitPrefs'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { workspaceApi } from '../lib/workspaceApi'
import { resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import { FeaturesSettings } from './FeaturesSettings'
import { anchorTarget } from './settingsIndex'
import { storeWorkspaces } from '../lib/workspaces'

/** The personal feature rows on Settings → Features, in order, before the workspace knows workspaces. */
const FEATURE_SWITCH_IDS = ['objectives', 'goals', 'time-sectors', 'energy-levels', 'billing', 'habits', 'unlinked-mentions', 'formatting-button'] as const

/** Every row once a workspace is known, in order: Plan, Work, Notes and habits (features-one-list D1). */
const ALL_ROWS = ['feature-calendar', 'feature-routines', 'feature-reviews', 'objectives', 'goals', 'time-sectors',
  'feature-focus', 'feature-time-tracking', 'energy-levels', 'billing', 'feature-locations',
  'feature-notes', 'habits', 'unlinked-mentions', 'formatting-button'] as const

const ws = (role: 'owner' | 'member', features: Record<string, boolean>) =>
  storeWorkspaces([{ id: 'w-p', name: 'Personal', icon: '', color: '', default: true, role, ownerId: 'u1', features, members: [], groups: [] }])
const rowIds = (root: Element) => [...root.querySelectorAll('[data-setting-row]')].map((el) => el.id).filter((id) => (ALL_ROWS as readonly string[]).includes(id))
const switchOf = (root: Element, id: string) => root.querySelector<HTMLButtonElement>(`#${id}-switch`)!

const member: User = { id: 'u1', email: 'sam@example.com', name: 'Sam', role: 'member', createdAt: 1 }

let n = 0
beforeEach(() => {
  useDatabase(`features-settings-${Date.now()}-${n++}`)
  resetDeviceId()
})

afterEach(() => { vi.restoreAllMocks() })

describe('FeaturesSettings', () => {
  it('lists every feature once, in three groups by purpose', async () => {
    await ws('owner', {})
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!r.container.querySelector('#feature-notes'))
    expect(rowIds(r.container)).toEqual([...ALL_ROWS])
    const groups = [...r.container.querySelectorAll('[data-settings-card] h2')].map((h) => h.textContent)
    expect(groups).toEqual(['Planning', 'Work', 'Notes and habits'])
    expect(r.container.querySelector('[data-feature-switch]')).toBeNull()
    await r.unmount()
  })

  it('gives each row its icon, and a Learn more that opens the feature\'s guide', async () => {
    await ws('owner', {})
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!r.container.querySelector('#feature-notes'))
    for (const id of ALL_ROWS) {
      const row = r.container.querySelector(`#${id}`)!
      expect(row.querySelector('[data-setting-icon] svg'), id).not.toBeNull()
      expect(row.querySelector('[data-learn-more]')?.getAttribute('data-help-screen'), id).toBe(`features/${id.replace(/^feature-/, '')}`)
      expect(switchOf(r.container, id), id).not.toBeNull()
    }
    await r.unmount()
  })

  it('shows a new account\'s core: Calendar on, the rest off, Habits once, no Objectives without Reviews (#2746)', async () => {
    await ws('owner', { notes: false, habits: false, 'time-tracking': false, focus: false, routines: false, reviews: false, locations: false })
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!r.container.querySelector('#feature-notes'))
    expect(switchOf(r.container, 'feature-calendar').getAttribute('aria-checked')).toBe('true')
    for (const id of ['feature-notes', 'feature-routines', 'feature-reviews', 'feature-focus', 'feature-time-tracking', 'feature-locations', 'habits']) {
      expect(switchOf(r.container, id).getAttribute('aria-checked'), id).toBe('false')
      expect(switchOf(r.container, id).disabled, id).toBe(false)
    }
    expect(r.container.querySelectorAll('#habits')).toHaveLength(1)
    expect(r.container.querySelector('#objectives')).toBeNull()
    await r.unmount()
  })

  it('locks the workspace switches for a member, and keeps the personal ones', async () => {
    await ws('member', { habits: false })
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!r.container.querySelector('#feature-notes'))
    expect(switchOf(r.container, 'feature-notes').disabled).toBe(true)
    expect(r.container.querySelector('#feature-notes [data-feature-locked]')?.textContent).toBe('Set by the workspace owner')
    expect(switchOf(r.container, 'habits').disabled).toBe(true)
    expect(r.container.querySelector('#habits [data-feature-locked]')).not.toBeNull()
    expect(switchOf(r.container, 'goals').disabled).toBe(false)
    expect(r.container.querySelector('#goals [data-feature-locked]')).toBeNull()
    await r.unmount()
  })

  it('turns a workspace feature on from its row', async () => {
    await ws('owner', { routines: false })
    const update = vi.spyOn(workspaceApi, 'update').mockResolvedValue(undefined as never)
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!r.container.querySelector('#feature-routines'))
    await click(switchOf(r.container, 'feature-routines'))
    expect(update).toHaveBeenCalledWith('w-p', { features: { routines: true } })
    await r.unmount()
  })

  it('turns Habits on for the workspace and the user at once, and off for the user only (D3)', async () => {
    await ws('owner', { habits: false })
    const update = vi.spyOn(workspaceApi, 'update').mockResolvedValue(undefined as never)
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!r.container.querySelector('#feature-notes'))
    await click(switchOf(r.container, 'habits'))
    await waitFor(async () => (await db.userPrefs.get(USER_PREFS_ID))?.habits === 'on')
    expect(update).toHaveBeenCalledWith('w-p', { features: { habits: true } })
    await r.unmount()
    update.mockClear()
    await ws('owner', {})
    await setHabitsOn(true)
    const r2 = await render(<FeaturesSettings />)
    await waitFor(() => !!r2.container.querySelector('#feature-notes') && switchOf(r2.container, 'habits')?.getAttribute('aria-checked') === 'true')
    await click(switchOf(r2.container, 'habits'))
    await waitFor(async () => (await db.userPrefs.get(USER_PREFS_ID))?.habits === 'off')
    expect(update).not.toHaveBeenCalled()
    await r2.unmount()
  })

  it('shows the personal rows before the device knows workspaces', async () => {
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!r.container.querySelector('#habits'))
    const ids = [...r.container.querySelectorAll('[data-setting-row]')].map((el) => el.id)
    expect(ids.filter((id) => (FEATURE_SWITCH_IDS as readonly string[]).includes(id))).toEqual([...FEATURE_SWITCH_IDS])
    expect(r.container.querySelector('#feature-notes')).toBeNull()
    await r.unmount()
  })

  it('gives the server owner a Desk row, last in Work, that turns desks.enabled on (desk-switch-settings)', async () => {
    await ws('owner', {})
    const get = vi.spyOn(api.desksSwitch, 'get').mockResolvedValue({ enabled: false })
    const put = vi.spyOn(api.desksSwitch, 'put').mockResolvedValue({ enabled: true })
    const r = await render(<FeaturesSettings isOwner />)
    await waitFor(() => !!r.container.querySelector('#feature-desk') && !switchOf(r.container, 'feature-desk').disabled)
    expect(get).toHaveBeenCalled()
    const work = [...r.container.querySelectorAll('[data-settings-card]')][1]
    expect([...work.querySelectorAll('[data-setting-row]')].at(-1)?.id).toBe('feature-desk')
    const row = r.container.querySelector('#feature-desk')!
    expect(row.textContent).toContain('This server')
    expect(row.querySelector('[data-learn-more]')?.getAttribute('data-help-screen')).toBe('features/desk')
    expect(switchOf(r.container, 'feature-desk').getAttribute('aria-checked')).toBe('false')
    await click(switchOf(r.container, 'feature-desk'))
    expect(put).toHaveBeenCalledWith(true)
    await waitFor(() => switchOf(r.container, 'feature-desk').getAttribute('aria-checked') === 'true')
    await r.unmount()
  })

  it('puts the Desk switch back when the server refuses', async () => {
    await ws('owner', {})
    vi.spyOn(api.desksSwitch, 'get').mockResolvedValue({ enabled: false })
    vi.spyOn(api.desksSwitch, 'put').mockRejectedValue(new Error('A server variable sets this'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await render(<FeaturesSettings isOwner />)
    await waitFor(() => !!r.container.querySelector('#feature-desk') && !switchOf(r.container, 'feature-desk').disabled)
    await click(switchOf(r.container, 'feature-desk'))
    await waitFor(() => !switchOf(r.container, 'feature-desk').disabled)
    expect(switchOf(r.container, 'feature-desk').getAttribute('aria-checked')).toBe('false')
    await r.unmount()
  })

  it('shows no Desk row to anyone but the server owner', async () => {
    await ws('owner', {})
    const get = vi.spyOn(api.desksSwitch, 'get').mockResolvedValue({ enabled: true })
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!r.container.querySelector('#feature-notes'))
    expect(r.container.querySelector('#feature-desk')).toBeNull()
    expect(get).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('Unlinked mentions is off by default and writes user_prefs.unlinked_mentions when turned on and off', async () => {
    await ws('owner', {})
    const r = await render(<FeaturesSettings />)
    const sw = () => r.container.querySelector<HTMLButtonElement>('#unlinked-mentions-switch')!
    await waitFor(() => !!sw())
    expect(r.container.querySelector('#unlinked-mentions')!.textContent).toContain('Unlinked mentions')
    expect(sw().getAttribute('aria-checked')).toBe('false')
    await click(sw())
    await waitFor(async () => (await db.userPrefs.get(USER_PREFS_ID))?.unlinked_mentions === 'on', 'the preference on')
    await waitFor(() => sw().getAttribute('aria-checked') === 'true')
    await click(sw())
    await waitFor(async () => (await db.userPrefs.get(USER_PREFS_ID))?.unlinked_mentions === 'off', 'the preference off')
    await waitFor(() => sw().getAttribute('aria-checked') === 'false')
    await r.unmount()
  })

  it('redirects old How you work switch anchors to Features', () => {
    for (const anchor of FEATURE_SWITCH_IDS) {
      expect(anchorTarget(member, 'account', anchor)).toEqual({ section: 'features', page: 'all', anchor })
    }
  })
})
