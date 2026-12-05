import { describe, expect, it, vi } from 'vitest'
import type { MouseEvent } from 'react'
import { DOUBLE_TAP_MS, tapTask } from './doubleTap'

// GitHub issue #2098: on a touch screen a second tap on the same calendar task opens it.
const touch = { nativeEvent: { pointerType: 'touch' } } as unknown as MouseEvent
const mouse = { nativeEvent: { pointerType: 'mouse' } } as unknown as MouseEvent

describe('tapTask', () => {
  it('a second tap on the same task opens it; the first selects', () => {
    const select = vi.fn(); const open = vi.fn()
    tapTask(touch, 'a', select, open, 1000)
    tapTask(touch, 'a', select, open, 1000 + DOUBLE_TAP_MS - 1)
    expect(select).toHaveBeenCalledTimes(1)
    expect(open).toHaveBeenCalledWith('a')
  })
  it('a slow second tap, or a tap on another task, selects again', () => {
    const select = vi.fn(); const open = vi.fn()
    tapTask(touch, 'b', select, open, 5000)
    tapTask(touch, 'b', select, open, 5000 + DOUBLE_TAP_MS + 1)
    tapTask(touch, 'c', select, open, 5000 + DOUBLE_TAP_MS + 2)
    expect(open).not.toHaveBeenCalled()
    expect(select).toHaveBeenCalledTimes(3)
  })
  it('a mouse click only selects (the double-click opens)', () => {
    const select = vi.fn(); const open = vi.fn()
    tapTask(mouse, 'd', select, open, 9000)
    tapTask(mouse, 'd', select, open, 9001)
    expect(open).not.toHaveBeenCalled()
    expect(select).toHaveBeenCalledTimes(2)
  })
})
