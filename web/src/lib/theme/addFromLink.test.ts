// @vitest-environment happy-dom
// Adding themes from a link or a paste (theme-library D4, D5, task 2.1): a new
// pair, the same theme reused, a taken name, the limit, Undo, and the ops that
// sync it like any saved theme.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { mutate, resetDeviceId } from '../ops'
import { undoBatch } from '../undo'
import nord from './builtin/nord.json'
import latte from './builtin/catppuccin-latte.json'
import { addThemes, canonicalTheme, planAdd } from './addFromLink'
import { liveThemes, MAX_CUSTOM_THEMES, saveCustomTheme } from './custom'
import type { ThemeDocument } from './format'

const DARK = { ...(nord as unknown as ThemeDocument), id: 'harbour-dark', name: 'Harbour Dark' }
const LIGHT = { ...(latte as unknown as ThemeDocument), id: 'harbour-light', name: 'Harbour Light', $schema: 'https://example.test/schema.json' }

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
})

const live = async () => liveThemes(await db.themes.toArray())
const prefs = () => db.userPrefs.get('me')

describe('adding themes from a link', () => {
  it('Add and use keeps a pair as two new themes and sets each side, as ops in the outbox', async () => {
    await mutate('user_prefs', 'me', { theme_light: '', theme_dark: 'builtin:dracula' })
    await db.outbox.clear()
    const { ids } = await addThemes([LIGHT, DARK], { use: true, prefs: await prefs() })
    const themes = await live()
    expect(themes.map((x) => x.doc.name).sort()).toEqual(['Harbour Dark', 'Harbour Light'])
    expect(ids.every((id) => !['harbour-dark', 'harbour-light'].includes(id))).toBe(true)
    expect(themes.find((x) => x.doc.kind === 'light')?.doc.$schema).toBeUndefined()
    expect((await prefs())?.theme_light).toBe(`user:${ids[0]}`)
    expect((await prefs())?.theme_dark).toBe(`user:${ids[1]}`)
    // The same ops a saved theme and a chosen side write, so another device converges on them.
    const fields = (await db.outbox.toArray()).map((o) => `${o.entity}.${o.field}`).sort()
    expect(fields).toEqual(['theme.created_at', 'theme.created_at', 'theme.deleted_at', 'theme.deleted_at', 'theme.doc', 'theme.doc', 'theme.position', 'theme.position', 'user_prefs.theme_dark', 'user_prefs.theme_light'])
  })

  it('Add leaves the sides as they are', async () => {
    await mutate('user_prefs', 'me', { theme_dark: 'builtin:dracula' })
    await addThemes([DARK], { use: false, prefs: await prefs() })
    expect(await live()).toHaveLength(1)
    expect((await prefs())?.theme_dark).toBe('builtin:dracula')
  })

  it('reuses a theme the user already keeps with the same colours, whatever its name', async () => {
    await saveCustomTheme('mine', { ...DARK, name: 'My harbour' })
    expect(planAdd([DARK], await live())).toMatchObject({ added: 0, items: [{ existing: 'mine' }] })
    await addThemes([DARK], { use: true, prefs: await prefs() })
    expect(await live()).toHaveLength(1)
    expect((await prefs())?.theme_dark).toBe('user:mine')
  })

  it('renames a theme whose name is taken by a different theme', async () => {
    await saveCustomTheme('other', { ...DARK, name: 'Harbour Dark', seeds: { ...DARK.seeds, accent: '#ff0000' } })
    await addThemes([DARK], { use: false, prefs: null })
    expect((await live()).map((x) => x.doc.name).sort()).toEqual(['Harbour Dark', 'Harbour Dark (2)'])
  })

  it('refuses a pair that would pass 20 themes', async () => {
    for (let i = 0; i < MAX_CUSTOM_THEMES - 1; i++) await saveCustomTheme(`th-${i}`, { ...DARK, seeds: { ...DARK.seeds, accent: `#0000${(16 + i).toString(16)}` } })
    expect(planAdd([LIGHT, DARK], await live()).fits).toBe(false)
    await expect(addThemes([LIGHT, DARK], { use: true, prefs: null })).rejects.toThrow(/20 themes/)
    expect(await live()).toHaveLength(MAX_CUSTOM_THEMES - 1)
  })

  it('Undo removes the added themes and puts the sides back', async () => {
    await mutate('user_prefs', 'me', { theme_light: 'builtin:solarized-light', theme_dark: '' })
    const { entry } = await addThemes([LIGHT, DARK], { use: true, prefs: await prefs() })
    await undoBatch(entry!.id)
    expect(await live()).toHaveLength(0)
    expect((await prefs())?.theme_light).toBe('builtin:solarized-light')
    expect((await prefs())?.theme_dark).toBe('')
  })

  it('compares themes without their id, name and $schema, keys in any order', () => {
    const shuffled = Object.fromEntries(Object.entries(DARK).reverse()) as ThemeDocument
    expect(canonicalTheme({ ...shuffled, id: 'x', name: 'y', $schema: 'z' })).toBe(canonicalTheme(DARK))
    expect(canonicalTheme({ ...DARK, seeds: { ...DARK.seeds, accent: '#123456' } })).not.toBe(canonicalTheme(DARK))
  })
})
