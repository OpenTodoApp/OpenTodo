// @vitest-environment happy-dom
// The menu's edge swipe (OpenSpec change edge-swipe-menu): a right swipe from the
// left edge opens the phone menu; anything else leaves it, and rows ignore the edge.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { edgeCommits, edgeSwipeAction, watchEdgeSwipe, watchesEdge } from './edgeSwipe'
import { beginSwipe, SWIPE } from './rowSwipe'

// Touch events as WebKit sends them: `touches` holds the fingers still down,
// `changedTouches` the one that started, moved or lifted; cancelable, so the swipe can
// hold them. Each event is 100 ms after the one before (its timeStamp), so no step is a flick.
type Pt = { x: number; y: number; id?: number }
let clock = 0
const touchEvent = (type: string, down: Pt[], changed: Pt[] = down) => {
  const e = new Event(type, { bubbles: true, cancelable: true }) as Event & { touches: unknown[]; changedTouches: unknown[] }
  const t = (p: Pt) => ({ identifier: p.id ?? 1, clientX: p.x, clientY: p.y })
  e.touches = down.map(t)
  e.changedTouches = changed.map(t)
  Object.defineProperty(e, 'timeStamp', { value: (clock += 100) })
  return e
}
/** One finger's event, dispatched on `at` (the window by default), as the browser sends it to the node the touch started on. */
const fire = (type: string, x: number, y = 300, at: EventTarget = window) => {
  const e = type === 'touchend' || type === 'touchcancel' ? touchEvent(type, [], [{ x, y }]) : touchEvent(type, [{ x, y }])
  at.dispatchEvent(e)
  return e
}

/** A one-finger swipe along `path`; returns the touchmove events, to read which were held. */
function swipe(path: [number, number][]) {
  const [[x0, y0], ...rest] = path
  fire('touchstart', x0, y0)
  const moves = rest.map(([x, y]) => fire('touchmove', x, y))
  const [xe, ye] = path[path.length - 1]
  fire('touchend', xe, ye)
  return moves
}

let stop: (() => void) | null = null
afterEach(() => { stop?.(); stop = null })

describe('edge swipe', () => {
  it('opens on a right swipe that starts at the edge', () => {
    const open = vi.fn()
    stop = watchEdgeSwipe(open, () => true)
    swipe([[5, 300], [30, 302], [80, 303], [130, 304]])
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('leaves the menu for a short swipe, a scroll, a left swipe, a start away from the edge, a mouse or a disabled menu', () => {
    const open = vi.fn()
    let on = true
    stop = watchEdgeSwipe(open, () => on)
    swipe([[5, 300], [30, 300]])
    swipe([[5, 300], [8, 340], [120, 360]])
    swipe([[15, 300], [2, 300]])
    swipe([[SWIPE.edge + 5, 300], [60, 300], [160, 300]])
    // A mouse sends no touch events.
    for (const [type, x] of [['pointerdown', 5], ['pointermove', 60], ['pointermove', 160], ['pointerup', 160]] as const)
      window.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: 300 }))
    on = false
    swipe([[5, 300], [60, 300], [160, 300]])
    expect(open).not.toHaveBeenCalled()
  })

  it('a row never takes a press in the edge strip', () => {
    const onLock = vi.fn()
    beginSwipe({ pointerId: 1, pointerType: 'touch', clientX: 5, clientY: 300 }, { onLock, onMove: () => {}, onEnd: () => {} })
    window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'touch', clientX: 80, clientY: 300 }))
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'touch', clientX: 80, clientY: 300 }))
    expect(onLock).not.toHaveBeenCalled()
  })

  // edge-swipe-back (GitHub issue 1323): back on a page with Back, the menu on a top-level page.
  it('goes back on a page with Back and opens the menu on a top-level page', () => {
    const back = vi.fn()
    const menu = vi.fn()
    stop = watchEdgeSwipe(() => edgeSwipeAction(back, menu)(), () => true)
    swipe([[5, 300], [30, 302], [80, 303], [130, 304]])
    expect(back).toHaveBeenCalledTimes(1)
    expect(menu).not.toHaveBeenCalled()
    stop()
    stop = watchEdgeSwipe(() => edgeSwipeAction(undefined, menu)(), () => true)
    swipe([[5, 300], [30, 302], [80, 303], [130, 304]])
    expect(menu).toHaveBeenCalledTimes(1)
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('leaves the installed web app on iOS to the system back swipe', () => {
    expect(watchesEdge({ shell: false, standalone: true, ios: true })).toBe(false)
    expect(watchesEdge({ shell: true, standalone: true, ios: true })).toBe(true)
    expect(watchesEdge({ shell: false, standalone: false, ios: true })).toBe(true)
    expect(watchesEdge({ shell: false, standalone: true, ios: false })).toBe(true)
  })
})

// swipe-back-follows D3: a third of the width, or a flick past the reveal distance.
describe('the commit rule over widths', () => {
  it('a fifth of the way, slowly, stays; a third goes, on a phone, a tablet and a wide tablet', () => {
    for (const w of [360, 768, 1024]) {
      expect(edgeCommits(w / 5, 0.1, w), `${w}: a fifth`).toBe(false)
      expect(edgeCommits(Math.ceil(w / 3), 0.1, w), `${w}: a third`).toBe(true)
    }
  })

  it('a flick goes back on a 1024 px tablet though the finger moved less than a third (the scenario "A flick on a tablet")', () => {
    expect(edgeCommits(120, 0.9, 1024)).toBe(true)
    expect(edgeCommits(40, 0.9, 1024)).toBe(false)
  })
})

describe('a follower', () => {
  it('moves with the finger and settles once: committed past a third, back under it', () => {
    const moves: number[] = []
    const settled: [boolean, number][] = []
    const open = vi.fn()
    const follower = { move: (dx: number) => void moves.push(dx), settle: (c: boolean, dx: number) => void settled.push([c, dx]) }
    // A slow drag: 100 ms between the events, so no step is a flick.
    stop = watchEdgeSwipe(open, () => true, { width: () => 390, follow: () => follower })
    swipe([[5, 300], [30, 302], [80, 303], [100, 304]])
    expect(moves).toEqual([25, 75, 95])
    expect(settled).toEqual([[false, 95]])
    expect(open).not.toHaveBeenCalled()
    swipe([[5, 300], [30, 302], [90, 303], [140, 304]])
    expect(settled.at(-1)).toEqual([true, 135])
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('a cancelled touch springs back', () => {
    const settled: boolean[] = []
    stop = watchEdgeSwipe(() => {}, () => true, { width: () => 390, follow: () => ({ move() {}, settle: (c) => void settled.push(c) }) })
    fire('touchstart', 5)
    fire('touchmove', 60)
    fire('touchmove', 200)
    fire('touchcancel', 200)
    expect(settled).toEqual([false])
  })
})

// GitHub issue 2280: on a page with a back arrow (a task's page) the swipe slid the page a
// little, then sprang back. The page lets the browser pan sideways, so WebKit took the
// unheld drag for its own scroll and cancelled the touch. The swipe now holds every
// sideways move from the edge, so the browser never pans, and a diagonal goes back cleanly.
describe('a back-arrow page on an iPhone (issue 2280)', () => {
  // The task page, as the phone draws it: the page scroller with the back arrow in its bar.
  function taskPage() {
    document.body.innerHTML = '<main><div id="content"><header><button data-page-back>Back</button></header><p>Notes</p></div></main>'
    const content = document.getElementById('content')!
    const back = vi.fn()
    const moved: number[] = []
    const settled: [boolean, number][] = []
    stop = watchEdgeSwipe(() => edgeSwipeAction(back, () => { throw new Error('the menu opened') })(), () => true, {
      width: () => 390,
      follow: () => ({
        move: (dx) => { moved.push(dx); content.style.transform = `translateX(${dx}px)` },
        settle: (c, dx) => { settled.push([c, dx]); content.style.transform = '' },
      }),
    })
    return { content, back, moved, settled }
  }
  afterEach(() => { document.body.innerHTML = '' })

  it('holds the page with its own touchmove listener, there before any touch starts (iOS reads them at touchstart)', () => {
    stop?.()
    const add = vi.spyOn(window, 'addEventListener')
    stop = watchEdgeSwipe(() => {}, () => true)
    expect(add.mock.calls.some(([type, , o]) => String(type) === 'touchmove' && typeof o === 'object' && o.passive === false)).toBe(true)
    const remove = vi.spyOn(window, 'removeEventListener')
    stop()
    stop = null
    expect(remove.mock.calls.some(([type]) => String(type) === 'touchmove')).toBe(true)
    vi.restoreAllMocks()
  })

  it('holds every sideways move from the first, so WebKit never pans or cancels the touch, and goes back', () => {
    const p = taskPage()
    // WebKit's first moves are a few points apart, with the drift of a thumb.
    const moves = swipe([[4, 420], [9, 421], [16, 423], [40, 426], [90, 430], [170, 433], [220, 434]])
    expect(moves.map((m) => m.defaultPrevented)).toEqual([true, true, true, true, true, true])
    expect(p.moved.at(-1)).toBe(216)
    expect(p.settled).toEqual([[true, 216]])
    expect(p.back).toHaveBeenCalledTimes(1)
  })

  it('a downward diagonal once taken goes back without scrolling the page under it', () => {
    const p = taskPage()
    const moves = swipe([[4, 300], [12, 303], [20, 306], [70, 340], [130, 390], [190, 450]])
    expect(moves.every((m) => m.defaultPrevented)).toBe(true)
    expect(p.settled).toEqual([[true, 186]])
    expect(p.back).toHaveBeenCalledTimes(1)
  })

  it('a move that is mostly down is the scroll: never held, nothing follows, no Back', () => {
    const p = taskPage()
    const moves = swipe([[4, 300], [6, 306], [9, 320], [60, 400], [160, 480]])
    expect(moves.some((m) => m.defaultPrevented)).toBe(false)
    expect(p.moved).toEqual([])
    expect(p.back).not.toHaveBeenCalled()
  })

  it('a first drift of a point or two to the right is not held: the scroll that follows is the browser\'s', () => {
    const p = taskPage()
    // iOS sends every point: (+2, +1) first, then the thumb goes down.
    const moves = swipe([[4, 300], [6, 301], [7, 304], [7, 312], [8, 360], [9, 460]])
    expect(moves.map((m) => m.defaultPrevented)).toEqual([false, false, false, false, false])
    expect(p.moved).toEqual([])
    expect(p.back).not.toHaveBeenCalled()
  })

  it('keeps following when a render replaces the node the touch started on', () => {
    const p = taskPage()
    const notes = p.content.querySelector('p')!
    fire('touchstart', 4, 420, notes)
    fire('touchmove', 30, 421, notes)
    fire('touchmove', 90, 422, notes)
    expect(p.content.style.transform).toBe('translateX(86px)')
    // The page re-renders: the node leaves the document, and its events no longer reach the window.
    notes.replaceWith(notes.cloneNode(true))
    const late = fire('touchmove', 160, 423, notes)
    expect(late.defaultPrevented).toBe(true)
    fire('touchend', 160, 423, notes)
    expect(p.settled).toEqual([[true, 156]])
    expect(p.content.style.transform).toBe('')
    expect(p.back).toHaveBeenCalledTimes(1)
  })

  it('handles an event once while the node is in the page', () => {
    const p = taskPage()
    const notes = p.content.querySelector('p')!
    fire('touchstart', 4, 420, notes)
    for (const x of [30, 60, 90]) fire('touchmove', x, 421, notes)
    fire('touchend', 90, 421, notes)
    expect(p.moved).toEqual([26, 56, 86])
    expect(p.settled).toEqual([[false, 86]])
  })

  it('a second finger that only taps ends the swipe', () => {
    const p = taskPage()
    fire('touchstart', 4, 420)
    fire('touchmove', 40, 421)
    window.dispatchEvent(touchEvent('touchstart', [{ x: 40, y: 421 }, { x: 200, y: 500, id: 2 }], [{ x: 200, y: 500, id: 2 }]))
    window.dispatchEvent(touchEvent('touchend', [{ x: 40, y: 421 }], [{ x: 200, y: 500, id: 2 }]))
    fire('touchmove', 200, 421)
    fire('touchend', 200, 421)
    expect(p.settled).toEqual([[false, 36]])
    expect(p.back).not.toHaveBeenCalled()
  })

  it('a touchcancel (the system took the touch) springs the page back and does not go back', () => {
    const p = taskPage()
    fire('touchstart', 4, 420)
    fire('touchmove', 20, 422)
    fire('touchmove', 140, 425)
    fire('touchcancel', 140, 425)
    // The finger's later events belong to no swipe.
    fire('touchend', 300, 425)
    expect(p.settled).toEqual([[false, 136]])
    expect(p.content.style.transform).toBe('')
    expect(p.back).not.toHaveBeenCalled()
  })

  it('a second finger ends the swipe, and a move a lifted drag already holds is left to it', () => {
    const p = taskPage()
    fire('touchstart', 4, 420)
    fire('touchmove', 30, 421)
    window.dispatchEvent(touchEvent('touchmove', [{ x: 80, y: 421 }, { x: 200, y: 500, id: 2 }], [{ x: 80, y: 421 }]))
    fire('touchend', 200, 421)
    expect(p.settled).toEqual([[false, 26]])
    const held = new Event('touchmove', { cancelable: true }) as Event & { touches: unknown[] }
    held.touches = [{ identifier: 1, clientX: 60, clientY: 420 }]
    fire('touchstart', 4, 420)
    held.preventDefault()
    window.dispatchEvent(held)
    fire('touchmove', 200, 420)
    fire('touchend', 200, 420)
    expect(p.back).not.toHaveBeenCalled()
  })
})
