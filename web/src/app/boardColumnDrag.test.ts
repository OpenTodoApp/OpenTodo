import { describe, expect, it } from 'vitest'
import { sideOf } from './boardColumnDrag'

describe('sideOf', () => {
  it('lands before a column on its left half and after it on its right half', () => {
    expect(sideOf(110, { left: 100, width: 288 })).toBe('before')
    expect(sideOf(300, { left: 100, width: 288 })).toBe('after')
  })
})
