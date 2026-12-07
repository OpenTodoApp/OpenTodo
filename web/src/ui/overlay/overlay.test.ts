import { describe, expect, it, vi } from 'vitest'
import { captureFocus, escapeTop, lockScroll, overlayDepth, pushOverlay } from './stack'

describe('overlay stack', () => {
  it('only the topmost overlay answers Escape', () => {
    const a = vi.fn(), b = vi.fn()
    const first = pushOverlay(a, null)
    const second = pushOverlay(b, null)
    expect(overlayDepth()).toBe(2)
    escapeTop()
    expect(b).toHaveBeenCalledTimes(1)
    expect(a).not.toHaveBeenCalled()
    second.pop()
    escapeTop()
    expect(a).toHaveBeenCalledTimes(1)
    first.pop()
    expect(escapeTop()).toBe(false)
  })
})

describe('scroll lock', () => {
  it('locks the page while any overlay is open and restores the previous value', () => {
    const body = { style: { overflow: 'scroll' } }
    const r1 = lockScroll(body)
    const r2 = lockScroll(body)
    expect(body.style.overflow).toBe('hidden')
    r1()
    r1() // releasing twice is harmless
    expect(body.style.overflow).toBe('hidden')
    r2()
    expect(body.style.overflow).toBe('scroll')
  })
})

describe('focus return', () => {
  it('returns focus to the trigger when focus fell back to the body', () => {
    const trigger = { focus: vi.fn(), isConnected: true }
    const doc = { activeElement: null as unknown, body: {} }
    const restore = captureFocus(trigger, doc)
    doc.activeElement = doc.body
    restore()
    expect(trigger.focus).toHaveBeenCalledTimes(1)
  })

  it('returns focus to the element focused at open time when there is no trigger', () => {
    const before = { focus: vi.fn() }
    const doc = { activeElement: before as unknown, body: {} }
    const inside = {}
    const restore = captureFocus(null, doc, (el) => el === inside)
    doc.activeElement = inside
    restore()
    expect(before.focus).toHaveBeenCalledTimes(1)
  })

  it('leaves focus alone when an action moved it elsewhere (an inline editor)', () => {
    const trigger = { focus: vi.fn(), isConnected: true }
    const doc = { activeElement: null as unknown, body: {} }
    const restore = captureFocus(trigger, doc, () => false)
    doc.activeElement = { tagName: 'INPUT' }
    restore()
    expect(trigger.focus).not.toHaveBeenCalled()
  })

  it('skips a trigger that is no longer in the document', () => {
    const trigger = { focus: vi.fn(), isConnected: false }
    const restore = captureFocus(trigger, { activeElement: null, body: {} })
    restore()
    expect(trigger.focus).not.toHaveBeenCalled()
  })
})
