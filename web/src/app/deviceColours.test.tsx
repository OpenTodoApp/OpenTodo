// @vitest-environment happy-dom
// Settings → Appearance → Own colours (OpenSpec change own-colours-per-device).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { applyOps, resetDeviceId } from '../lib/ops'
import { click, render, waitFor } from '../ui/test-utils'
import { AppearanceProvider } from './AppearanceProvider'
import { AppearanceSection } from './AppearanceSection'

const look = vi.hoisted(() => ({ current: '' }))
vi.mock('../lib/localData', async (load) => {
  const actual = await load<typeof import('../lib/localData')>()
  return { ...actual, useWorkspaceStateLoaded: () => {
    const state = actual.useWorkspaceStateLoaded()
    return look.current && state ? { ...state, all: false, current: look.current } : state
  } }
})

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  for (const a of ['data-theme', 'data-accent', 'style']) document.documentElement.removeAttribute(a)
})

const root = () => document.documentElement
const tile = (id: string) => document.querySelector<HTMLButtonElement>(`[data-theme-tile="${id}"]`)!
const own = () => document.getElementById('appearance-own-colours-switch')!
let n = 0
/** A choice made on another device, after a sync. */
const synced = (field: string, value: string) => applyOps([{ id: `x${++n}`, entity: 'user_prefs', entityId: 'me', field, value, ts: Date.now() + n, device: 'laptop' }] as never)

describe('Own colours', () => {
  it('Graphite stays here, another device changes nothing here, and off follows the account', async () => {
    const r = await render(<AppearanceProvider><AppearanceSection /></AppearanceProvider>)
    await synced('theme_accent', 'violet')
    await waitFor(() => root().getAttribute('data-accent') === 'violet', 'the account')
    await click(own())
    await waitFor(() => own().getAttribute('aria-checked') === 'true', 'on')
    expect(root().getAttribute('data-accent')).toBe('violet')
    await click(tile('graphite'))
    await waitFor(() => root().getAttribute('data-accent') === 'graphite', 'graphite here')
    expect(await db.outbox.count()).toBe(0)
    await synced('theme_accent', 'rose')
    await synced('theme_mode', 'dark')
    await waitFor(async () => (await db.userPrefs.get('me'))?.theme_mode === 'dark', 'synced')
    expect(root().getAttribute('data-accent')).toBe('graphite')
    expect(root().hasAttribute('data-theme')).toBe(false)
    await click(own())
    await waitFor(() => root().getAttribute('data-accent') === 'rose' && root().getAttribute('data-theme') === 'dark', 'the account again')
    await r.unmount()
  })

  it('wins over the themes of a workspace', async () => {
    look.current = 'w1'
    await synced('theme_mode', 'dark')
    await synced('workspace_themes', JSON.stringify({ w1: { dark: 'builtin:nord' } }))
    const r = await render(<AppearanceProvider><AppearanceSection /></AppearanceProvider>)
    await waitFor(() => !!document.getElementById('ot-theme')?.textContent, 'the workspace theme')
    await click(own())
    await waitFor(() => !document.getElementById('ot-theme')?.textContent, 'own colours')
    await r.unmount()
  })
})
