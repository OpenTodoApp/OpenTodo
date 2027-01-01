import { describe, expect, it } from 'vitest'
import { settleFit } from './OneLineLabels'

// #4091: the rows share the labels column, so a chip shown can take back the room it was measured
// in; the count must settle instead of flipping between two values.
describe('settleFit', () => {
  it('takes the first measure', () => {
    expect(settleFit(null, 2, 600, -1)).toBe(2)
  })

  it('shrinks whenever the chips no longer fit', () => {
    expect(settleFit(2, 1, 600, -1)).toBe(1)
  })

  it('does not grow back while the row keeps the width it shrank at', () => {
    expect(settleFit(1, 2, 600, 600)).toBe(1)
  })

  it('grows again once the row is wider', () => {
    expect(settleFit(1, 2, 640, 600)).toBe(2)
  })

  it('settles: a measure that alternates ends on the smaller count', () => {
    let last: number | null = null
    let shrunkAt = -1
    const seen: number[] = []
    for (const measured of [2, 1, 2, 1, 2, 1]) {
      const next = settleFit(last, measured, 600, shrunkAt)
      if (last !== null && next < last) shrunkAt = 600
      last = next
      seen.push(next)
    }
    expect(seen).toEqual([2, 1, 1, 1, 1, 1])
  })
})
