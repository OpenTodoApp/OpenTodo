// @vitest-environment happy-dom
// The theme for the native surfaces (native-kit task 1.3): the roles equal the colours the
// stylesheet and the themes' sheets draw, and the event changes its id with any change.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import css from '../../index.css?raw'
import { parseRgba, toHex } from '../../ui/tokens/resolve'
import { composite, hexToRgb } from '../colourMath'
import type { ShellRoles } from '../../generated/bridge'
import { validate } from '../../generated/bridgeSchema'
import { deriveTheme } from './derive'
import type { AppliedTheme } from './apply'
import type { ThemeDocument, ThemeKind } from './format'
import { modeTokens } from './generate'
import { NATIVE_ROLES, nativeTheme, probeRoles, roleHex, roleName, rolesFromTokens } from './nativeRoles'

const byte = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0')
const builtin = (id: string) => JSON.parse(readFileSync(join(__dirname, `builtin/${id}.json`), 'utf8')) as ThemeDocument
const applied = (id: string): AppliedTheme => ({ ...deriveTheme(builtin(id)), hash: 'h' })

/** The roles as the stylesheet draws them for a side (what the probe reads in a browser). */
function stylesheetRoles(kind: ThemeKind): ShellRoles {
  const tokens = modeTokens(css, kind)
  const lookup = (n: string) => tokens[n]
  return Object.fromEntries(NATIVE_ROLES.map((n) => {
    const c = parseRgba(tokens[n], lookup)
    return [roleName(n), toHex(c) + (c.a < 1 ? byte(c.a) : '')]
  }))
}

afterEach(() => vi.restoreAllMocks())

describe('roles', () => {
  it('reads the values a theme sheet holds', () => {
    expect(roleHex('#0a0b0c')).toBe('#0a0b0c')
    expect(roleHex('oklch(1 0 0)')).toBe('#ffffff')
    expect(roleHex('oklch(0 0 0 / 0.5)')).toBe('#00000080')
    expect(roleHex('color-mix(in oklab, red, blue)')).toBeNull()
  })

  // The stylesheet's dark soft steps are translucent and a derived theme writes them opaque:
  // the same colour once drawn over the surface, which is how both are compared.
  it.each(['light', 'dark'] as const)('OpenTodo %s, derived as a theme, draws the stylesheet roles', (kind) => {
    const drawn = (roles: ShellRoles) => {
      const surface = hexToRgb(roles.surface)
      return Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, v.length === 9 ? toHex(composite({ ...hexToRgb(v.slice(0, 7)), a: parseInt(v.slice(7), 16) / 255 }, surface)) : v]))
    }
    // A derived token is written to four decimals, so a channel may round one step apart.
    const got = drawn(rolesFromTokens(applied(`opentodo-${kind}`).tokens))
    const want = drawn(stylesheetRoles(kind))
    expect(Object.keys(got)).toEqual(Object.keys(want))
    const far = Object.keys(want).filter((k) => [1, 3, 5].some((i) => Math.abs(parseInt(got[k].slice(i, i + 2), 16) - parseInt(want[k].slice(i, i + 2), 16)) > 1))
    expect(far.map((k) => `${k}: ${got[k]} for ${want[k]}`)).toEqual([])
  })

  it('every built-in theme has every role, each a contract colour', () => {
    for (const f of ['solarized-light', 'solarized-dark', 'nord', 'dracula', 'gruvbox-light']) {
      const roles = rolesFromTokens(applied(f).tokens)
      expect(Object.keys(roles), f).toEqual(NATIVE_ROLES.map(roleName))
      expect(validate('ShellRoles', roles), f).toBeNull()
    }
  })

  it('leaves out a token a theme lacks, so the shell falls back', () => {
    const roles = rolesFromTokens({ canvas: '#fdf6e3', accent: 'not a colour' })
    expect(roles).toEqual({ canvas: '#fdf6e3' })
  })

  it('a document that cannot draw probes nothing', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(probeRoles('light')).toEqual({})
    expect(document.body.children).toHaveLength(0)
  })

  it('the chart ramp and the desktop surfaces are not roles', () => {
    expect(NATIVE_ROLES).not.toContain('chart-base')
    expect(NATIVE_ROLES).not.toContain('pop')
    expect(NATIVE_ROLES).toContain('hue-slate-text')
  })
})

describe('the theme event', () => {
  const probe = (side: ThemeKind) => stylesheetRoles(side)

  it('OpenTodo on both sides: the stylesheet roles, the default shape and Inter', () => {
    const probed: string[] = []
    const t = nativeTheme({ themes: {}, mode: 'system', density: 'comfortable', shown: 'light', probe: (s) => (probed.push(s), probe(s)) })
    expect(probed).toEqual(['light', 'dark'])
    expect(t).toMatchObject({ light: stylesheetRoles('light'), dark: stylesheetRoles('dark'), radius: { chip: 6, control: 7, card: 8, surface: 10, popover: 12, phoneCard: 16 }, density: 'comfortable', typeface: 'inter' })
    expect(t).not.toHaveProperty('side')
    expect(validate('ShellTheme', t)).toBeNull()
  })

  it('a themed side reads its sheet; the shown theme sets shape and type; a forced side is named', () => {
    const dark: AppliedTheme = { ...applied('solarized-dark'), radius: { chip: 2, control: 3, card: 4, surface: 5, popover: 6 }, font: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif', list: 15, titleWeight: 600 }
    const probed: string[] = []
    const t = nativeTheme({ themes: { dark }, mode: 'dark', density: 'compact', shown: 'dark', probe: (s) => (probed.push(s), probe(s)) })
    expect(probed).toEqual(['light'])
    expect(t.dark).toEqual(rolesFromTokens(dark.tokens))
    expect(t).toMatchObject({ side: 'dark', density: 'compact', typeface: 'serif', listSize: 15, titleWeight: 600, radius: { chip: 2, popover: 6, phoneCard: 16 } })
    expect(validate('ShellTheme', t)).toBeNull()
  })

  it('the id changes with anything in the event, and only then', () => {
    const base = { themes: {}, mode: 'system' as const, density: 'comfortable' as const, shown: 'light' as const, probe }
    const a = nativeTheme(base)
    expect(nativeTheme(base).id).toBe(a.id)
    expect(nativeTheme({ ...base, density: 'compact' }).id).not.toBe(a.id)
    expect(nativeTheme({ ...base, mode: 'light' }).id).not.toBe(a.id)
    expect(nativeTheme({ ...base, probe: (s) => ({ ...probe(s), accent: '#123456' }) }).id).not.toBe(a.id)
    expect(nativeTheme({ ...base, textScale: 1.25 }).id).not.toBe(a.id)
  })

  it("carries this device's text size, and leaves it out when the device follows the system", () => {
    const base = { themes: {}, mode: 'system' as const, density: 'comfortable' as const, shown: 'light' as const, probe }
    expect(nativeTheme(base)).not.toHaveProperty('textScale')
    const t = nativeTheme({ ...base, textScale: 1.5 })
    expect(t.textScale).toBe(1.5)
    expect(validate('ShellTheme', t)).toBeNull()
  })

  it('says when priority circles are outlined, and leaves it out when they are filled (#4109)', () => {
    const base = { themes: {}, mode: 'system' as const, density: 'comfortable' as const, shown: 'light' as const, probe }
    expect(nativeTheme(base)).not.toHaveProperty('priorityOutline')
    const t = nativeTheme({ ...base, priorityOutline: true })
    expect(t.priorityOutline).toBe(true)
    expect(t.id).not.toBe(nativeTheme(base).id)
    expect(validate('ShellTheme', t)).toBeNull()
  })
})
