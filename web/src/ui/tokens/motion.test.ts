// Motion tokens (OpenSpec change motion-v2, design D1; design-system "Reduced motion"):
// the moment and the spring are declared once, the spring never overshoots, and no
// duration in the stylesheet is longer than the moment.
import { describe, expect, it } from 'vitest'
import css from '../../index.css?raw'

/** The screens' and the kit's code (not tests): animations started from script live here. */
const code = import.meta.glob<string>(['../../{app,ui,phone,page,lib}/**/*.{ts,tsx}', '!../../**/*.test.{ts,tsx}', '!../../**/*.stories.tsx'], { query: '?raw', import: 'default', eager: true })

/**
 * A duration written as a number in a script animation or an arbitrary `animate-[…]`
 * class (design-system-consolidation D10): it takes `motionMs()` or a duration token.
 */
export function literalDurations(path: string, source: string): string[] {
  return source.split('\n').flatMap((line, i) => [
    ...(/\.animate\??\.?\(/.test(line) ? [...line.matchAll(/\bduration:\s*\d+/g)] : []),
    ...line.matchAll(/animate-\[[^\]]*_\d+m?s[_\]]/g),
  ].map((m) => `${path}:${i + 1}: ${m[0]}`))
}

const declarations = (name: string) => [...css.matchAll(new RegExp(`${name}\\s*:\\s*([^;]+);`, 'g'))].map((m) => m[1].trim())

describe('motion tokens', () => {
  it('declares the moment and the spring exactly once, outside the no-motion block', () => {
    expect(declarations('--duration-moment')).toEqual(['400ms', '0ms'])
    expect(declarations('--ease-spring')).toHaveLength(1)
  })

  it('the spring is an ease-out without overshoot', () => {
    const [x1, y1, x2, y2] = declarations('--ease-spring')[0].match(/cubic-bezier\(([^)]+)\)/)![1].split(',').map(Number)
    for (const v of [x1, y1, x2, y2]) expect(v).toBeGreaterThanOrEqual(0)
    expect(y1).toBeLessThanOrEqual(1)
    expect(y2).toBeLessThanOrEqual(1)
  })

  it('no declared duration is longer than 400 ms', () => {
    const times = [...css.matchAll(/(?<![\w-])(\d+(?:\.\d+)?)(ms|s)\b/g)].map((m) => Number(m[1]) * (m[2] === 's' ? 1000 : 1))
    expect(times.length).toBeGreaterThan(0)
    expect(Math.max(...times)).toBeLessThanOrEqual(400)
  })

  it('no script animation or animate-[…] class writes its own duration (design-system-consolidation D10)', () => {
    expect(Object.entries(code).flatMap(([path, src]) => literalDurations(path, src))).toEqual([])
    expect(literalDurations('x.ts', "row.animate(frames, { duration: 1200 })")).toEqual(['x.ts:1: duration: 1200'])
    expect(literalDurations('x.tsx', '<i className="animate-[row-fade-in_250ms_ease]" />')).toEqual(['x.tsx:1: animate-[row-fade-in_250ms_'])
    expect(literalDurations('x.ts', "row.animate(frames, { duration: motionMs('moment') })")).toEqual([])
  })
})
