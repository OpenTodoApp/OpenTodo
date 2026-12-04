// The edge swipe on phones (OpenSpec changes edge-swipe-menu and edge-swipe-back,
// GitHub issues 1232 and 1323): a touch that starts at the left edge and moves right
// goes back on a page with a Back (a task, a note, a nested page) and opens the menu
// on a top-level page, as in an iOS app. The installed web app on iOS keeps the
// system's own back swipe, so the watcher is off there. The row swipes leave that
// strip alone (rowSwipe.ts SWIPE.edge); the lock is theirs. With a follower
// (swipe-back-follows) the page or the menu moves with the finger while it drags.
// Right to left the swipe starts at the right edge and moves left (arabic-rtl D4).
import { fromStartEdge, inlineDelta } from '../lib/direction'
import { lockOf, SWIPE } from './rowSwipe'

/** What a right edge swipe does: Back when the page has one, else the menu. */
export function edgeSwipeAction(back: (() => void) | undefined, openMenu: () => void): () => void {
  return back ?? openMenu
}

/**
 * Whether the page itself should watch the edge: not in the installed web app on an
 * iPhone or iPad (Safari's standalone mode), which has the system's back swipe and no
 * way to turn it off, so a watcher would make one swipe do two things.
 */
export function watchesEdge(env: { shell: boolean; standalone: boolean; ios: boolean }): boolean {
  return env.shell || !(env.standalone && env.ios)
}

/**
 * Whether a release goes through (swipe-back-follows D3): past a third of `width` (the
 * screen for Back, the drawer for the menu), or a flick (faster than SWIPE.flick) past
 * the reveal distance, so a tablet's flick goes back as a phone's does.
 */
export function edgeCommits(dx: number, velocity: number, width: number): boolean {
  return dx >= width / 3 || (dx > SWIPE.reveal && velocity > SWIPE.flick)
}

/** What moves with the finger: `move` on every step of the drag, `settle` once on release or cancel. */
export interface EdgeFollower {
  move(dx: number): void
  settle(commit: boolean, dx: number): void
}

export interface EdgeOptions {
  /** The width a release is measured against; without it, three times the row's commit distance (the fixed 96 px of before). */
  width?: () => number
  /** What follows this drag, read when the swipe is taken; none with reduced motion. */
  follow?: () => EdgeFollower | null
}

/** The touch with this identifier among `list`, if it is still there. */
function touchOf(list: TouchList, id: number): Touch | undefined {
  for (let i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i]
  return undefined
}

/** Sideways travel from which an undecided move is held, while it goes at least twice as far sideways as up or down. */
const HOLD = 4

/**
 * Listens for edge swipes on the window while `enabled()` says the swipe may act, and
 * calls `open` on a right swipe that commits (edgeCommits). Returns a function that
 * stops listening.
 *
 * Touch events, not pointer events (GitHub issue 2280): the page lets the browser pan
 * sideways (`touch-action: manipulation`), and a page that follows the finger overflows
 * its frame, so WebKit took a sideways drag on a page with Back for its own scroll and
 * cancelled the pointer, and the page sprang back. A touchmove can be prevented: from
 * the first clearly sideways move the swipe holds the touch, so the browser neither
 * scrolls nor cancels it, and any other move is left to the scroll.
 */
export function watchEdgeSwipe(open: () => void, enabled: () => boolean, opts: EdgeOptions = {}): () => void {
  // The swipe under way: its move, end and cancel; none between swipes.
  let active: { move(ev: TouchEvent): void; end(ev: TouchEvent): void; cancel(): void } | null = null
  const onMove = (ev: TouchEvent) => active?.move(ev)
  const onEnd = (ev: TouchEvent) => active?.end(ev)
  const onCancel = () => active?.cancel()
  // Touch events go to the node the touch started on, even once a render has taken it out
  // of the page, where they no longer reach the window: there the swipe listens on the node.
  // Only while it is out, so an event in the page is handled once, on the window, after the
  // gestures that may hold it first (a lifted drag).
  const detached = (node: Node, handle: (ev: TouchEvent) => void) => (ev: TouchEvent) => { if (!node.isConnected) handle(ev) }
  const start = (e: TouchEvent) => {
    // A second finger, even one that only taps, ends the swipe under way.
    if (active) {
      if (e.touches.length > 1) active.cancel()
      return
    }
    const t0 = e.changedTouches[0]
    if (e.touches.length !== 1 || !t0 || fromStartEdge(t0.clientX) >= SWIPE.edge || !enabled()) return
    const id = t0.identifier
    const x0 = t0.clientX
    const y0 = t0.clientY
    const node = e.target instanceof Node ? e.target : null
    const onNode = node && { move: detached(node, onMove), end: detached(node, onEnd), cancel: detached(node, onCancel) }
    let taken = false
    let dx = 0
    let last = { x: x0, t: e.timeStamp }
    let velocity = 0
    let follower: EdgeFollower | null = null
    let width = 3 * SWIPE.commit
    const stop = () => {
      active = null
      if (!node || !onNode) return
      node.removeEventListener('touchmove', onNode.move as EventListener)
      node.removeEventListener('touchend', onNode.end as EventListener)
      node.removeEventListener('touchcancel', onNode.cancel as EventListener)
    }
    const cancel = () => {
      stop()
      if (taken) follower?.settle(false, Math.max(0, dx))
    }
    const move = (ev: TouchEvent) => {
      const p = touchOf(ev.touches, id)
      // A second finger (a pinch) ends the swipe.
      if (!p || ev.touches.length > 1) return cancel()
      dx = inlineDelta(p.clientX - x0)
      const dy = p.clientY - y0
      if (!taken) {
        // A move another gesture already holds (a lifted drag) is not the swipe's.
        if (ev.defaultPrevented) return stop()
        const lock = lockOf(dx, dy)
        if (lock === 'scroll' || (lock === 'swipe' && dx < 0)) return stop()
        // Undecided: a clearly sideways move is held, so the browser does not start its
        // own pan before the swipe can take the touch; a drift of a point or two is not.
        if (lock !== 'swipe') {
          if (dx >= HOLD && dx > 2 * Math.abs(dy) && ev.cancelable) ev.preventDefault()
          return
        }
        taken = true
        width = opts.width?.() ?? width
        follower = opts.follow?.() ?? null
      }
      // Taken: the page neither scrolls nor pans under the finger, whatever the angle.
      if (ev.cancelable) ev.preventDefault()
      follower?.move(Math.max(0, dx))
      if (ev.timeStamp > last.t) velocity = inlineDelta(p.clientX - last.x) / (ev.timeStamp - last.t)
      last = { x: p.clientX, t: ev.timeStamp }
    }
    const end = (ev: TouchEvent) => {
      if (touchOf(ev.touches, id)) return
      stop()
      if (!taken) return
      const commit = edgeCommits(dx, velocity, width) && enabled()
      follower?.settle(commit, Math.max(0, dx))
      if (commit) open()
    }
    active = { move, end, cancel }
    if (node && onNode) {
      node.addEventListener('touchmove', onNode.move as EventListener, { passive: false })
      node.addEventListener('touchend', onNode.end as EventListener)
      node.addEventListener('touchcancel', onNode.cancel as EventListener)
    }
  }
  // One touchmove listener for the watcher's lifetime, not one per swipe: iOS WebKit
  // decides whether a touch may scroll from the listeners present when it starts, so a
  // listener added by the touchstart itself could not hold the page (as lib/dnd.ts holdPage).
  window.addEventListener('touchstart', start, { passive: true })
  window.addEventListener('touchmove', onMove, { passive: false })
  window.addEventListener('touchend', onEnd)
  window.addEventListener('touchcancel', onCancel)
  return () => {
    active?.cancel()
    window.removeEventListener('touchstart', start)
    window.removeEventListener('touchmove', onMove)
    window.removeEventListener('touchend', onEnd)
    window.removeEventListener('touchcancel', onCancel)
  }
}
