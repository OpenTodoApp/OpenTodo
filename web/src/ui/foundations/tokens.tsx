// Shared helpers for the Foundations stories: read token values from the element's
// own theme (so side-by-side shows both), and show live contrast ratios. The pages
// print what the stylesheet gives, never a copied number (design-system-consolidation D1).
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { contrast } from '../tokens/contrast'
import { parseRgba, toHex } from '../tokens/resolve'

export function useTokenValues(names: readonly string[]) {
  const ref = useRef<HTMLDivElement>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  useLayoutEffect(() => {
    if (!ref.current) return
    const cs = getComputedStyle(ref.current)
    setValues(Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(`--ot-${n}`).trim()])))
  }, [names])
  return { ref, values }
}

/** Custom properties as the document resolves them (`--duration-ui` → "120ms"). */
export function useCssVars(names: readonly string[]): Record<string, string> {
  const [values, setValues] = useState<Record<string, string>>({})
  const key = names.join('|')
  useLayoutEffect(() => {
    const cs = getComputedStyle(document.documentElement)
    setValues(Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(n).trim()])))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the names, by value
  }, [key])
  return values
}

/** A drawn element's computed style, read once it is laid out (a class's real size, radius or width). */
export function useComputed<T extends HTMLElement>(read: (cs: CSSStyleDeclaration) => string) {
  const ref = useRef<T>(null)
  const [text, setText] = useState('')
  useLayoutEffect(() => {
    if (ref.current) setText(read(getComputedStyle(ref.current)))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once, after the first layout
  }, [])
  return { ref, text }
}

/** "22px" → "22", "-0.33px" → "-0.33": px values without the unit, to two places. */
export function px(value: string): string {
  const n = parseFloat(value)
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : value
}

export function ratio(fg?: string, bg?: string): string {
  if (!fg || !bg) return '–'
  try {
    return `${contrast(fg, bg).toFixed(2)}:1`
  } catch {
    return 'translucent'
  }
}

/** A token's computed value as the sRGB hex it draws (OKLCH and mixes resolved, tokens-v2 D2). */
export function hex(value?: string): string {
  if (!value) return '–'
  try {
    const c = parseRgba(value)
    return c.a < 1 ? `${toHex(c)} at ${Math.round(c.a * 100)}%` : toHex(c)
  } catch {
    return value
  }
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-h2 font-semibold">{title}</h2>
      {children}
    </section>
  )
}
