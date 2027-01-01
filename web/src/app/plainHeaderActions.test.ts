import { describe, expect, it } from 'vitest'
import css from '../index.css?raw'

// The plain header's quieter actions (plain-header D1-D2): a filled or danger button keeps
// its own colours, so "New person" on the accent stays readable in light and dark.
describe('plain header actions', () => {
  it('quiets only the plain buttons', () => {
    const rules = css.split('\n').filter((l) => l.includes('[data-page-plain] [data-page-actions]') && l.includes('color:'))
    expect(rules.length).toBeGreaterThan(0)
    for (const r of rules) expect(r, r).toContain(':not(.ui-btn--primary, .ui-btn--danger)')
  })
})
