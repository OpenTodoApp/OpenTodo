// A task block's title never pushes its time line out (GitHub issue 2753): the title
// gets as many lines as fit at its 18 px line height, after the padding and, from
// 30 px, the 16 px time line, so a long title leaves the times visible while the
// block is extended.
import { describe, expect, it } from 'vitest'
import { BLOCK_TIME_LINE_FROM, blockTitleLines } from './DayColumn'

describe('blockTitleLines', () => {
  it('fits the title and the time line in the block at every height', () => {
    for (let height = 12; height <= 600; height++) {
      const timeLine = height >= BLOCK_TIME_LINE_FROM ? 16 : 0
      const lines = blockTitleLines(height)
      expect(lines).toBeGreaterThanOrEqual(1)
      // From 38 px one title line and the time line fit whole (4 + 18 + 16).
      if (height >= 38) expect(4 + lines * 18 + timeLine).toBeLessThanOrEqual(height)
    }
  })

  it('gives a one-hour block two title lines and keeps one for the shortest', () => {
    expect(blockTitleLines(15)).toBe(1)
    expect(blockTitleLines(60)).toBe(2)
  })
})
