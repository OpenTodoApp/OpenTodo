// The stored order and choice of the quick filters (quick-filters D5).
import { describe, expect, it } from 'vitest'
import { moveQuickFilter, quickFilterLayout, writeQuickFilters } from './quickFilters'

describe('quick filters', () => {
  it('reads empty as every quick filter in the default order', () => {
    expect(quickFilterLayout('')).toEqual([
      { kind: 'quick', shown: true }, { kind: 'under30', shown: true }, { kind: 'over60', shown: true }, { kind: 'unestimated', shown: true },
    ])
  })

  it('keeps the stored order, hides a "-" entry and appends the missing ones, shown', () => {
    expect(quickFilterLayout('over60,-quick').map((e) => `${e.shown ? '' : '-'}${e.kind}`)).toEqual(['over60', '-quick', 'under30', 'unestimated'])
  })

  it('ignores unknown and repeated ids on read and keeps the unknown ones on write', () => {
    const raw = 'later,under30,-hologram,under30'
    const layout = quickFilterLayout(raw)
    expect(layout.map((e) => e.kind)).toEqual(['under30', 'quick', 'over60', 'unestimated'])
    expect(writeQuickFilters(moveQuickFilter(layout, 1, -1), raw)).toBe('quick,under30,over60,unestimated,later,-hologram')
  })

  it('does not move past either end', () => {
    const layout = quickFilterLayout('')
    expect(moveQuickFilter(layout, 0, -1)).toEqual(layout)
    expect(moveQuickFilter(layout, 3, 1)).toEqual(layout)
  })
})
