// @vitest-environment happy-dom
// A device's own colours (OpenSpec change own-colours-per-device, D1 and D2).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { setAppearance, setCustomAccent, readAppearance } from './appearance'
import { db } from './db'
import { DEVICE_COLOURS_KEY, getDeviceColours, setDeviceColours, withDeviceColours } from './deviceColours'
import { resetDeviceId } from './ops'
import { addThemes } from './theme/addFromLink'
import { readThemeChoice, setCustomThemeChoice, setDefaultThemeChoice, setInstanceThemeChoice, setThemeChoice } from './theme/choice'
import nord from './theme/builtin/nord.json'
import type { ThemeDocument } from './theme/format'
import type { UserPrefs } from './types'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
})

const account = { theme_mode: 'dark', theme_accent: 'violet', theme_dark: 'builtin:nord', density: 'compact' } as Partial<UserPrefs>

describe('own colours on one device', () => {
  it('starts from the account and changes nothing until something is chosen', () => {
    expect(withDeviceColours(account, getDeviceColours())).toBe(account)
    setDeviceColours(true, account)
    const row = withDeviceColours(account, getDeviceColours())
    expect(readAppearance(row)).toEqual(readAppearance(account))
    expect(readThemeChoice(row, 'dark').id).toBe('nord')
  })

  it('every colour choice stays on the device, with no op; density is still an op', async () => {
    setDeviceColours(true, account)
    await setAppearance('theme_mode', 'light')
    await setCustomAccent('#1f6feb')
    await setAppearance('theme_accent', 'graphite')
    await setThemeChoice('dark', 'opentodo-dark')
    await setCustomThemeChoice('light', 'mine')
    expect(await db.outbox.count()).toBe(0)
    expect(getDeviceColours()).toEqual({ theme_mode: 'light', theme_accent: 'graphite', theme_accent_custom: '#1f6feb', theme_light: 'user:mine', theme_dark: '' })
    await setInstanceThemeChoice('light', 'served')
    expect(getDeviceColours()?.theme_light).toBe('instance:served')
    await setDefaultThemeChoice('light')
    expect(getDeviceColours()?.theme_light).toBe('')
    await setAppearance('density', 'compact')
    expect((await db.outbox.toArray()).map((o) => o.field)).toEqual(['density'])
  })

  it('off, the account applies again and choices are ops', async () => {
    setDeviceColours(true, account)
    await setAppearance('theme_accent', 'graphite')
    setDeviceColours(false, account)
    expect(localStorage.getItem(DEVICE_COLOURS_KEY)).toBeNull()
    expect(withDeviceColours(account, getDeviceColours())).toBe(account)
    await setAppearance('theme_accent', 'teal')
    expect((await db.outbox.toArray()).map((o) => `${o.field}=${o.value}`)).toEqual(['theme_accent=teal'])
  })

  it('a stored state that cannot be read is off; a field of another type is the default', () => {
    for (const bad of ['{', '"x"', '[]', 'null']) {
      localStorage.setItem(DEVICE_COLOURS_KEY, bad)
      expect(getDeviceColours(), bad).toBeNull()
    }
    localStorage.setItem(DEVICE_COLOURS_KEY, '{"theme_mode":3,"theme_accent":"plaid","extra":"x"}')
    const row = withDeviceColours(account, getDeviceColours())
    expect(readAppearance(row)).toMatchObject({ mode: 'system', accent: 'emerald' })
    expect(row).not.toHaveProperty('extra')
  })

  it('Add and use from a theme link syncs the theme and keeps the choice here', async () => {
    setDeviceColours(true, account)
    const { ids } = await addThemes([nord as unknown as ThemeDocument], { use: true, prefs: account })
    expect(getDeviceColours()?.theme_dark).toBe(`user:${ids[0]}`)
    expect(new Set((await db.outbox.toArray()).map((o) => o.entity))).toEqual(new Set(['theme']))
  })
})
