// @vitest-environment happy-dom
// The side panel follows the cursor after its paint (#3629), and not while j or k is held:
// it draws once, the task the cursor stopped on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { followTaskAfterPaint, panelTaskId, setTaskSplit } from './panel'
import { installShortcutDispatcher } from './shortcuts/dispatch'

const key = (type: 'keydown' | 'keyup', repeat = false) => window.dispatchEvent(new KeyboardEvent(type, { key: 'j', repeat }))
// The paint and the timer after it, on fake clocks: no wait races a loaded machine.
const frames = () => vi.runAllTimers()

describe('the panel follows the cursor', () => {
  let undo: () => void
  let uninstall: () => void
  beforeEach(() => {
    uninstall = installShortcutDispatcher()
    vi.spyOn(window, 'matchMedia').mockImplementation((q) => ({ matches: true, media: q, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false }) as MediaQueryList)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
    undo = setTaskSplit(true, undefined, 'panel')
  })
  afterEach(() => { undo(); uninstall(); vi.useRealTimers(); vi.restoreAllMocks() })

  it('after the paint of a single press', () => {
    key('keydown')
    followTaskAfterPaint('a')
    expect(panelTaskId()).not.toBe('a')
    frames()
    expect(panelTaskId()).toBe('a')
  })

  it('once, when a held key is let go', () => {
    key('keydown')
    key('keydown', true)
    followTaskAfterPaint('a')
    key('keydown', true)
    followTaskAfterPaint('b')
    frames()
    expect(panelTaskId()).toBeNull()
    key('keyup')
    frames()
    expect(panelTaskId()).toBe('b')
  })
})
