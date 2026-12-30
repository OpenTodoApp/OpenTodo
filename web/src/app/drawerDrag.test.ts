// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDrawerDrag, DRAWER_DRAG_EVENT, drawerLock, onShellDrawerDrag, ownsSideways, settlesOpen, watchDrawerTouches, type DrawerDrag, type DrawerPort, type ShellDrawerDrag } from './drawerDrag'
import { DRAWER_SHOWN } from './drawerFollow'

let drags: boolean, open: boolean, blocked: boolean, sets: boolean[], el: HTMLElement, port: DrawerPort, drag: DrawerDrag, stops: (() => void)[]

const shift = () => el.style.transform
const shown = () => document.documentElement.style.getPropertyValue(DRAWER_SHOWN)
/** A touch event with one finger; the page's own clock for the speed. */
function touch(type: string, x: number, y: number, at: number, target: EventTarget = document.body) {
  const e = new Event(type, { bubbles: true, cancelable: true })
  const p = [{ identifier: 1, clientX: x, clientY: y, target }]
  Object.defineProperties(e, { touches: { value: type === 'touchstart' || type === 'touchmove' ? p : [] }, changedTouches: { value: p }, timeStamp: { value: at } })
  target.dispatchEvent(e)
  return e
}
const app = (d: ShellDrawerDrag) => !window.dispatchEvent(new CustomEvent(DRAWER_DRAG_EVENT, { cancelable: true, detail: d }))

beforeEach(() => {
  vi.useFakeTimers()
  drags = true; open = false; blocked = false; sets = []
  document.body.innerHTML = '<aside></aside><main><p>text</p><div class="row" style="touch-action: pan-y">row</div></main>'
  el = document.querySelector('aside')!
  Object.defineProperty(el, 'offsetWidth', { value: 300 })
  port = { state: () => (blocked ? null : open ? 'open' : 'closed'), set: (o) => { open = o; sets.push(o) } }
  drag = createDrawerDrag(port, () => el)
  stops = [watchDrawerTouches(drag, port, { drags: () => drags, strip: () => true }), onShellDrawerDrag(drag, () => drags)]
})
afterEach(() => { for (const s of stops) s(); drag.dispose(); vi.useRealTimers(); document.body.innerHTML = '' })

describe('drawer follows the finger', () => {
  it('settles by place, or by the direction of a flick', () => {
    expect(settlesOpen(0.6, 0)).toBe(true)
    expect(settlesOpen(0.4, 0)).toBe(false)
    expect(settlesOpen(0.1, 0.5)).toBe(true)
    expect(settlesOpen(0.9, -0.5)).toBe(false)
  })

  it('takes a sideways move and leaves a scroll', () => {
    expect(drawerLock(12, 3, 1)).toBe('take')
    expect(drawerLock(-12, 3, 1)).toBe('leave')
    expect(drawerLock(-12, 3, -1)).toBe('take')
    expect(drawerLock(3, 12, 1)).toBe('leave')
    expect(drawerLock(6, 2, 1)).toBeNull()
  })

  it('is pulled in from the middle of the page, as far as the finger moves', () => {
    const p = document.querySelector('p')!
    touch('touchstart', 100, 300, 0, p)
    touch('touchmove', 120, 300, 100, p)
    expect(open).toBe(true)
    expect(shift()).toBe('translateX(-280px)')
    touch('touchmove', 280, 300, 400, p)
    expect(shift()).toBe('translateX(-120px)')
    expect(shown()).toBe('0.6')
    expect(touch('touchend', 280, 300, 900, p).defaultPrevented).toBe(true)
    expect(shift()).toBe('translateX(0px)')
    vi.advanceTimersByTime(400)
    expect(open).toBe(true)
    expect(shift()).toBe('')
    expect(shown()).toBe('')
  })

  it('goes back out when let go short', () => {
    touch('touchstart', 10, 300, 0)
    touch('touchmove', 60, 300, 200)
    expect(shift()).toBe('translateX(-240px)') // its edge at the finger from the strip
    touch('touchend', 60, 300, 900)
    expect(open).toBe(true) // until it is out
    vi.advanceTimersByTime(400)
    expect(open).toBe(false)
    expect(shift()).toBe('')
  })

  it('is pushed out to the left, also by a flick', () => {
    open = true
    touch('touchstart', 200, 300, 0, el)
    touch('touchmove', 180, 300, 20, el)
    touch('touchmove', 150, 300, 40, el)
    expect(shift()).toBe('translateX(-50px)')
    touch('touchend', 150, 300, 45, el)
    vi.advanceTimersByTime(400)
    expect(open).toBe(false)
  })

  it('leaves a row its swipe, and everything while a dialog is open', () => {
    const row = document.querySelector('.row')!
    expect(ownsSideways(row, 1)).toBe(true)
    touch('touchstart', 100, 300, 0, row)
    touch('touchmove', 200, 300, 100, row)
    touch('touchend', 200, 300, 200, row)
    expect(sets).toEqual([])
    touch('touchstart', 10, 300, 0, row) // the strip is the drawer's, on a row too
    touch('touchmove', 60, 300, 100, row)
    expect(open).toBe(true)
    touch('touchcancel', 60, 300, 120, row)
    vi.advanceTimersByTime(400)
    blocked = true
    touch('touchstart', 10, 300, 0)
    touch('touchmove', 60, 300, 100)
    expect(open).toBe(false)
  })

  it("goes on with the app's drag when the system takes the touch, before or after its cancel", () => {
    for (const cancelFirst of [true, false]) {
      open = false
      touch('touchstart', 5, 300, 0)
      touch('touchmove', 30, 300, 50)
      if (cancelFirst) touch('touchcancel', 30, 300, 60)
      expect(app({ phase: 'start', x: 40 })).toBe(true)
      if (!cancelFirst) touch('touchcancel', 30, 300, 60)
      expect(app({ phase: 'move', x: 90 })).toBe(true)
      expect(shift()).toBe('translateX(-210px)')
      expect(app({ phase: 'end', x: 90 })).toBe(true)
      vi.advanceTimersByTime(400)
      expect(open).toBe(true)
    }
  })

  it('refuses the app while the drawer is open or a dialog is', () => {
    open = true
    expect(app({ phase: 'start', x: 10 })).toBe(false)
    expect(app({ phase: 'end', x: 10 })).toBe(false)
    open = false; blocked = true
    expect(app({ phase: 'start', x: 10 })).toBe(false)
  })

  it('changes nothing in a browser, on a tablet and with an older app', () => {
    drags = false
    open = true
    touch('touchstart', 200, 300, 0, el)
    touch('touchmove', 100, 300, 20, el)
    touch('touchend', 100, 300, 40, el)
    open = false
    expect(app({ phase: 'start', x: 10 })).toBe(false)
    expect(sets).toEqual([])
    expect(shift()).toBe('')
  })

  it('is caught on its way out where it is seen, in either direction', () => {
    touch('touchstart', 10, 300, 0)
    touch('touchmove', 100, 300, 200)
    touch('touchend', 100, 300, 900)
    el.getBoundingClientRect = () => ({ right: 80, left: -220 }) as DOMRect
    touch('touchstart', 60, 300, 950, el)
    touch('touchmove', 72, 300, 1000, el)
    expect(shift()).toBe('translateX(-208px)')
    touch('touchmove', 260, 300, 1400, el)
    touch('touchend', 260, 300, 1900, el)
    vi.advanceTimersByTime(400)
    expect(open).toBe(true)
    expect(shift()).toBe('')
  })

  it('waits for the system gesture where it is, then goes back out', () => {
    touch('touchstart', 10, 300, 0)
    touch('touchmove', 100, 300, 200)
    touch('touchcancel', 100, 300, 210)
    vi.advanceTimersByTime(100)
    expect(shift()).toBe('translateX(-200px)')
    expect(app({ phase: 'start', x: 110 })).toBe(true)
    vi.advanceTimersByTime(400)
    expect(shift()).toBe('translateX(-190px)')
    app({ phase: 'cancel', x: 0 })
    vi.advanceTimersByTime(400)
    expect(open).toBe(false)
  })

  it('ends where it began when a dialog opens or the window changes its width', () => {
    touch('touchstart', 10, 300, 0)
    touch('touchmove', 100, 300, 200)
    blocked = true
    touch('touchmove', 200, 300, 300)
    expect([open, shift(), shown()]).toEqual([false, '', ''])
    touch('touchend', 200, 300, 400)
    blocked = false
    expect(app({ phase: 'start', x: 60 })).toBe(true)
    vi.stubGlobal('innerWidth', window.innerWidth + 300)
    app({ phase: 'move', x: 90 })
    expect([open, shift()]).toEqual([false, ''])
    vi.unstubAllGlobals()
  })

  it('stays open when the app gives up a drag that caught it on its way in', () => {
    app({ phase: 'start', x: 10 })
    app({ phase: 'end', x: 200, velocity: 1 })
    vi.advanceTimersByTime(50)
    expect(app({ phase: 'start', x: 250 })).toBe(true)
    app({ phase: 'cancel', x: 0 })
    vi.advanceTimersByTime(400)
    expect([open, shift()]).toEqual([true, ''])
  })

  it('ends where it began when a second finger comes down', () => {
    touch('touchstart', 10, 300, 0)
    touch('touchmove', 250, 300, 200)
    const second = new Event('touchstart', { bubbles: true, cancelable: true })
    const at = (identifier: number, clientX: number) => ({ identifier, clientX, clientY: 300, target: document.body })
    Object.defineProperties(second, { touches: { value: [at(1, 250), at(2, 100)] }, changedTouches: { value: [at(2, 100)] }, timeStamp: { value: 250 } })
    document.body.dispatchEvent(second)
    touch('touchmove', 300, 300, 300)
    vi.advanceTimersByTime(400)
    expect([open, shift()]).toEqual([false, ''])
  })

  it('leaves nothing behind when motion is turned off during a drag', () => {
    touch('touchstart', 10, 300, 0)
    touch('touchmove', 200, 300, 200)
    const mm = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList)
    touch('touchend', 200, 300, 900)
    expect([open, shift(), shown()]).toEqual([true, '', ''])
    mm.mockRestore()
  })

  it('right to left, refuses the app and follows the page from the other side', () => {
    document.documentElement.dir = 'rtl'
    try {
      expect(app({ phase: 'start', x: 10 })).toBe(false)
      const w = window.innerWidth
      touch('touchstart', w - 10, 300, 0)
      touch('touchmove', w - 100, 300, 200)
      expect(shift()).toBe('translateX(200px)')
    } finally { document.documentElement.dir = '' }
  })
})
