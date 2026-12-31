// The account's theme for the native surfaces (native-kit D2, task 1.3): the colour roles
// of both sides as `#rrggbb` or `#rrggbbaa`, and the shape and type the theme sets, for
// the channel's `theme` event. A side with a theme of its own reads the resolved tokens the
// app writes into its sheet; a side showing an OpenTodo theme reads the stylesheet itself
// through a hidden probe, so the accent, a custom accent included, comes out as drawn.
// Lazy: only the channel host imports it.
import type { ShellRadius, ShellRoles, ShellTheme, ShellTypeface } from '../../generated/bridge'
import { labToRgb, lchToLab, toHex } from '../colourMath'
import { themeHash, type AppliedTheme, type ThemeCache } from './apply'
import { CSS_TOKENS, DEFAULT_RADIUS, FONT_STACKS } from './tokens'

type Side = 'light' | 'dark'

/** The stylesheet tokens the native components read: all but the chart ramp and the desktop-only surfaces (the same rule as scripts/tokens.mjs). */
export const NATIVE_ROLES: readonly string[] = CSS_TOKENS.filter((n) => !/^(chart-|pop$|sidebar$)/.test(n))

/** `text-strong` → `textStrong`, the role's name on the channel. */
export const roleName = (token: string): string => token.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())

const HEX = /^#[0-9a-f]{6}$/
const OKLCH = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/
const byte = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')

/** A value the app writes into a theme's sheet (`#rrggbb` or `oklch(L C H[ / a])`) as `#rrggbb[aa]`; null for anything else. */
export function roleHex(value: string): string | null {
  const v = value.trim()
  if (HEX.test(v)) return v
  const m = OKLCH.exec(v)
  if (!m) return null
  const alpha = m[4] === undefined ? 1 : Number(m[4])
  return toHex(labToRgb(lchToLab(Number(m[1]), Number(m[2]), Number(m[3])))) + (alpha < 1 ? byte(alpha) : '')
}

/** The roles of a theme's resolved tokens; a token it lacks or cannot read is left out (the shell falls back). */
export function rolesFromTokens(tokens: Record<string, string>): ShellRoles {
  const out: ShellRoles = {}
  for (const n of NATIVE_ROLES) {
    const hex = typeof tokens[n] === 'string' ? roleHex(tokens[n]) : null
    if (hex) out[roleName(n)] = hex
  }
  return out
}

/**
 * The roles of a side's OpenTodo theme as the stylesheet draws them: a hidden element with
 * that side's `data-theme` inherits the root's accent, and a 1 px canvas turns each computed
 * colour into bytes. Empty where the document cannot draw (the shell then uses its table).
 */
export function probeRoles(side: Side, doc: Document = document): ShellRoles {
  const ctx = doc.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!ctx || !doc.body) return {}
  const el = doc.createElement('div')
  el.setAttribute('data-theme', side)
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none'
  doc.body.append(el)
  const out: ShellRoles = {}
  try {
    const style = doc.defaultView!.getComputedStyle(el)
    for (const n of NATIVE_ROLES) {
      el.style.color = `var(--ot-${n})`
      const colour = style.color
      if (!colour) continue
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = colour
      ctx.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
      out[roleName(n)] = '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('') + (a < 255 ? a.toString(16).padStart(2, '0') : '')
    }
  } finally {
    el.remove()
  }
  return out
}

function typeface(font: string | undefined): ShellTypeface {
  if (!font) return 'inter'
  if (font === FONT_STACKS.serif) return 'serif'
  if (font === FONT_STACKS.mono) return 'mono'
  // The system face, or a font installed on this device only.
  return 'system'
}

export interface NativeThemeInput {
  /** The resolved themes of each side; an absent side shows its OpenTodo theme. */
  themes: ThemeCache
  mode: 'system' | 'light' | 'dark'
  density: 'comfortable' | 'compact'
  /** The side shown now: its theme sets the shape and type. */
  shown: Side
  /** The roles of a side's OpenTodo theme ({@link probeRoles} in the app). */
  probe: (side: Side) => ShellRoles
  /** This device's explicit text size (Settings → Appearance); absent when it follows the system. */
  textScale?: number
  /** Settings → Appearance → Priority circles is Outline (#4109); filled otherwise. */
  priorityOutline?: boolean
}

/** The `theme` event: both sides' roles, the shown theme's shape and type, and an id that changes with any of it. */
export function nativeTheme({ themes, mode, density, shown, probe, textScale, priorityOutline }: NativeThemeInput): ShellTheme {
  const side = (s: Side): ShellRoles => (themes[s] ? rolesFromTokens(themes[s].tokens) : probe(s))
  const t: AppliedTheme | undefined = themes[shown]
  const radius: ShellRadius = { ...DEFAULT_RADIUS, ...t?.radius, phoneCard: 16 }
  const body: Omit<ShellTheme, 'id'> = {
    light: side('light'),
    dark: side('dark'),
    ...(mode === 'system' ? {} : { side: mode }),
    radius,
    density,
    typeface: typeface(t?.font),
    ...(t?.list ? { listSize: t.list } : {}),
    ...(t?.titleWeight ? { titleWeight: t.titleWeight } : {}),
    ...(textScale ? { textScale } : {}),
    ...(priorityOutline ? { priorityOutline } : {}),
  }
  return { id: themeHash(JSON.stringify(body), 1), ...body }
}
