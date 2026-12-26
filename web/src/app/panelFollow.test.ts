// @vitest-environment happy-dom
// The side panel follows the cursor after its paint (#3629), and not while j or k is held:
// it draws once, the task the cursor stopped on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { followTaskAfterPaint, panelTaskId, setTaskSplit } from './panel'

const key = (type: 'keydown' | 'keyup', repeat = false) => window.dispatchEvent(new KeyboardEvent(type, { key: 'j', repeat }))
const frames = async () => { await new Promise((r) => requestAnimationFrame(() => r(null))); await new Promise((r) => setTimeout(r, 5)) }

describe('the panel follows the cursor', () => {
  let undo: () => void
  beforeEach(() => {
    vi.spyOn(window, 'matchMedia').mockImplementation((q) => ({ matches: true, media: q, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false }) as MediaQueryList)
    undo = setTaskSplit(true, undefined, 'panel')
  })
  afterEach(() => { undo(); vi.restoreAllMocks() })

  it('after the paint of a single press', async () => {
    key('keydown')
    followTaskAfterPaint('a')
    expect(panelTaskId()).not.toBe('a')
    await frames()
    expect(panelTaskId()).toBe('a')
  })

  it('once, when a held key is let go', async () => {
    key('keydown')
    key('keydown', true)
    followTaskAfterPaint('a')
    key('keydown', true)
    followTaskAfterPaint('b')
    await frames()
    expect(panelTaskId()).toBeNull()
    key('keyup')
    await frames()
    expect(panelTaskId()).toBe('b')
  })
})
