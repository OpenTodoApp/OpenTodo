// The inks of the supporter's stamps (OpenSpec change supporting-member, design D2). They
// are printed drawings: the same in light and dark, and in the saved picture, so they are
// fixed colours and not tokens.
import type { StampId } from '../../lib/supporter'

export const PAPER = '#fff'
export const INK = '#0f172a'
export const RULE = '#cbd5e1'
export const POSTMARK = '#475569'
export const SUN = '#fde68a'
export const LEAF = '#86efac'
export const PEACH = '#fdba74'
export const DEEP_SEA = '#155e75'
export const ROSE = '#fda4af'
export const SKY = '#7dd3fc'
export const HILL = '#047857'
export const VALLEY = '#064e3b'

/** The ground of each stamp and the light ink of its lines. */
export const STAMP_INKS: Record<StampId, { ground: string; light: string }> = {
  2026: { ground: '#065f46', light: '#6ee7b7' },
  2027: { ground: '#1e3a8a', light: '#93c5fd' },
  2028: { ground: '#9f1239', light: '#fda4af' },
  2029: { ground: '#0e7490', light: '#a5f3fc' },
  first: { ground: '#7c2d12', light: '#fdba74' },
  helper: { ground: '#5b21b6', light: '#c4b5fd' },
}

/** The paper's edge and its shadow, on any background. */
export const PAPER_EDGE = { filter: 'drop-shadow(0 0 0.6px rgb(15 23 42 / 0.7)) drop-shadow(0 2px 4px rgb(15 23 42 / 0.2))' }

/** The light that crosses a stamp under the pointer; `x` and `y` run from 0 to 1. */
export const sheen = (x: number, y: number) =>
  `radial-gradient(circle at ${x * 100}% ${y * 100}%, rgb(255 255 255 / 0.75), transparent 42%), linear-gradient(${100 + x * 60}deg, transparent ${x * 60}%, #f0abfc66, #67e8f966, #fde68a66, transparent ${40 + x * 60}%)`
