// The phone drawer under the finger (drawer-follows-finger), as in other Android apps: a
// drag to the right pulls the closed drawer in, a drag to the left pushes the open one out,
// the scrim follows, and the release settles by the place or the speed of the finger.
//
// Two sources move it: the page's own touches (watchDrawerTouches), and the Android app for
// touches that never reach the page (onShellDrawerDrag): the system's left-edge gesture, the
// app's own left strip, and the native lists drawn over the page.
import { fromStartEdge, inlineDelta } from '../lib/direction'
import { DRAWER_SHOWN, DRAWER_STRIP } from './drawerFollow'
import { noMotion, prefersReducedMotion } from './motion'

export type DrawerState = 'open' | 'closed' | null
export interface DrawerPort {
  /** Null where the sidebar is no drawer, or something else covers the page. */
  state(): DrawerState
  set(open: boolean): void
}

const SETTLE_MS = 200
const SLOP = 10
/** How long a touch the system took away may still come back as its edge gesture (also DrawerPull.HANDOVER_MS). */
const HANDOVER_MS = 150
/** px per ms from which the direction of a flick decides, not the place. */
const FLICK = 0.4

/** Whether a release leaves the drawer open: a flick's direction, else more than half of it is in. */
export function settlesOpen(shown: number, velocity: number): boolean {
  if (Math.abs(velocity) >= FLICK) return velocity > 0
  return shown > 0.5
}

/** Whether a move is the drawer's ('take'), another gesture's ('leave'), or undecided. `sign`: 1 opens, -1 closes, 0 either (a drawer on its way). */
export function drawerLock(dx: number, dy: number, sign: 1 | -1 | 0): 'take' | 'leave' | null {
  const ax = Math.abs(dx), ay = Math.abs(dy)
  if (ay > SLOP && ay >= ax) return 'leave'
  if (ax <= SLOP) return null
  if (ax <= ay) return null
  return sign === 0 || dx * sign > 0 ? 'take' : 'leave'
}

/** Whether the element under the finger uses sideways moves itself: a swipe row, a drag handle, a scroller, a field being edited. */
export function ownsSideways(target: EventTarget | null, sign: 1 | -1): boolean {
  if (!(target instanceof Element)) return false
  const field = target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
  if (field && (field === document.activeElement || field.contains(document.activeElement) || field.matches('input[type="range"]'))) return true
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    if (el.hasAttribute('data-drawer-scrim')) return false
    const style = getComputedStyle(el)
    if (style.touchAction === 'none' || style.touchAction === 'pan-y') return true
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(style.overflowX)) {
      const at = Math.abs(el.scrollLeft)
      if (sign > 0 ? at > 1 : at < el.scrollWidth - el.clientWidth - 1) return true
    }
  }
  return false
}

export interface DrawerDrag {
  /** Takes the drawer, also one still on its way; false when it is not in the state the drag starts from. */
  begin(kind: 'open' | 'close', by: 'page' | 'app'): boolean
  /** The drawer's inner edge at `px` from the start of the screen. */
  to(px: number): void
  release(velocity: number): void
  settle(open: boolean): void
  /** Back to where the drag found it; with `wait` only once the system's edge gesture had time to go on with it. */
  giveUp(wait?: boolean): void
  readonly active: boolean
  /** Let go and on its way: a finger may catch it in either direction. */
  readonly settling: boolean
  /** Who moves it: the app takes a drag of the page over when the system's edge gesture takes the touch. */
  readonly by: 'page' | 'app'
  readonly at: number
  dispose(): void
}

export function createDrawerDrag(port: DrawerPort, el: () => HTMLElement | null): DrawerDrag {
  const root = document.documentElement
  let drawer: HTMLElement | null = null
  let width = 320, screen = 0
  let at = 0
  let active = false
  let was = false
  let by: 'page' | 'app' = 'page'
  let settling: { open: boolean; timer: ReturnType<typeof setTimeout> } | null = null
  let waiting: ReturnType<typeof setTimeout> | undefined

  const still = () => prefersReducedMotion() || noMotion()
  const place = (animated: boolean) => {
    if (!drawer) return
    const ease = `${SETTLE_MS}ms cubic-bezier(0.2, 0, 0, 1)`
    drawer.style.transition = animated ? `transform ${ease}` : 'none'
    drawer.style.transform = `translateX(${inlineDelta(at - width)}px)`
    root.style.setProperty('--drawer-fade', animated ? `opacity ${ease}` : 'none')
    root.style.setProperty(DRAWER_SHOWN, String(at / width))
  }
  /** Hands the drawer back to its classes, which say the same place: nothing moves. */
  const free = () => {
    const d = drawer
    drawer = null
    root.style.removeProperty(DRAWER_SHOWN)
    root.style.removeProperty('--drawer-fade')
    if (!d) return
    d.style.transform = ''
    // Two frames: the class has changed and been drawn before its own transition is back.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (drawer !== d) d.style.transition = '' }))
  }
  const finish = () => {
    if (!settling) return
    clearTimeout(settling.timer)
    const { open } = settling
    settling = null
    if (!open) port.set(false)
    // The closed class is there once React has drawn it.
    if (open) free()
    else requestAnimationFrame(() => { if (!active && !settling) free() })
  }
  /** A dialog has opened, or the window has another width, since the drag began: it ends where it started. */
  const lost = () => {
    if (port.state() !== null && window.innerWidth === screen) return false
    clearTimeout(waiting)
    active = false
    free()
    port.set(was)
    return true
  }
  /** Where the eye sees the drawer's edge while it settles. */
  const seen = () => {
    const r = drawer?.getBoundingClientRect()
    return r ? Math.max(0, Math.min(width, fromStartEdge(root.dir === 'rtl' ? r.left : r.right))) : at
  }

  const drag: DrawerDrag = {
    get active() { return active },
    get settling() { return settling !== null },
    get by() { return by },
    get at() { return at },
    begin(kind, who) {
      if (active) {
        clearTimeout(waiting)
        if (lost()) return false
        by = who
        return true
      }
      const state = port.state()
      if (settling) {
        if (state === null) return false
        clearTimeout(settling.timer)
        was = settling.open
        settling = null
        at = seen()
      } else {
        if (state !== (kind === 'open' ? 'closed' : 'open')) return false
        drawer = el()
        if (!drawer) return false
        width = drawer.offsetWidth || 320
        was = kind === 'close'
        at = was ? width : 0
      }
      screen = window.innerWidth
      active = true
      by = who
      if (still()) return true
      place(false)
      // Open from the start: the page behind is covered, and the app lays the page over its own screen.
      if (state === 'closed') port.set(true)
      return true
    },
    to(px) {
      if (!active || lost()) return
      at = Math.max(0, Math.min(width, px))
      if (!still()) place(false)
    },
    release(velocity) { drag.settle(settlesOpen(at / width, velocity)) },
    settle(open) {
      if (!active || lost()) return
      clearTimeout(waiting)
      active = false
      if (still()) { free(); port.set(open); return }
      at = open ? width : 0
      if (open) port.set(true)
      place(true)
      settling = { open, timer: setTimeout(finish, SETTLE_MS + 20) }
    },
    giveUp(wait = false) {
      clearTimeout(waiting)
      if (wait && active) waiting = setTimeout(() => drag.settle(was), HANDOVER_MS)
      else drag.settle(was)
    },
    dispose() {
      if (settling) clearTimeout(settling.timer)
      clearTimeout(waiting)
      settling = null
      active = false
      free()
    },
  }
  return drag
}

/** Speed over the last tenth of a second, in px per ms towards the end of the line. */
function speedometer() {
  let points: { x: number; t: number }[] = []
  return {
    add(x: number, t: number) { points = [...points.filter((p) => t - p.t <= 100), { x, t }] },
    read(t: number) {
      const recent = points.filter((p) => t - p.t <= 100)
      if (recent.length < 2) return 0
      const a = recent[0], b = recent[recent.length - 1]
      return b.t > a.t ? inlineDelta(b.x - a.x) / (b.t - a.t) : 0
    },
  }
}

/**
 * The page's own touches. `drags` says whether a drag moves the drawer here (in the Android
 * app; a browser keeps its edge swipe), `strip` whether the start strip is the page's: with the
 * native frame the app watches it.
 */
export function watchDrawerTouches(drag: DrawerDrag, port: DrawerPort, may: { drags(): boolean; strip(): boolean }): () => void {
  let touch: { id: number; x: number; y: number; sign: 1 | -1 | 0; taken: boolean; from: number | null; speed: ReturnType<typeof speedometer>; node: EventTarget | null } | null = null
  const find = (list: TouchList) => { for (let i = 0; i < list.length; i++) if (list[i].identifier === touch?.id) return list[i]; return undefined }
  const drop = () => {
    const t = touch
    touch = null
    if (t?.node) for (const [type, fn] of onNode) t.node.removeEventListener(type, fn as EventListener)
  }

  const start = (e: TouchEvent) => {
    if (touch) { if (e.touches.length > 1) cancel(); return }
    const p = e.changedTouches[0]
    if (e.touches.length !== 1 || !p || drag.active || !may.drags()) return
    const state = port.state()
    if (!state) return
    const sign = drag.settling ? 0 : state === 'closed' ? 1 : -1
    const strip = sign > 0 && fromStartEdge(p.clientX) < DRAWER_STRIP
    if (strip ? !may.strip() : sign !== 0 && ownsSideways(e.target, sign)) return
    if (sign > 0 && !(window.getSelection()?.isCollapsed ?? true)) return
    // Pulled in from the strip its edge is at the finger; from further in it moves as far as the finger does.
    touch = { id: p.identifier, x: p.clientX, y: p.clientY, sign, taken: false, from: strip ? fromStartEdge(p.clientX) : null, speed: speedometer(), node: e.target }
    touch.speed.add(p.clientX, e.timeStamp)
    // A render may take the touched node out of the page; its touches then no longer reach the window.
    for (const [type, fn] of onNode) touch.node?.addEventListener(type, fn as EventListener, { passive: false })
  }
  const move = (e: TouchEvent) => {
    if (!touch) return
    const p = find(e.touches)
    if (!p || e.touches.length > 1) return cancel()
    const dx = inlineDelta(p.clientX - touch.x), dy = p.clientY - touch.y
    if (!touch.taken) {
      if (e.defaultPrevented) return drop()
      const lock = drawerLock(dx, dy, touch.sign)
      if (lock === 'leave') return drop()
      if (lock === null) {
        // Clearly sideways already: held, so the browser starts no pan of its own.
        if ((touch.sign === 0 ? Math.abs(dx) : dx * touch.sign) >= 4 && Math.abs(dx) > 2 * Math.abs(dy) && e.cancelable) e.preventDefault()
        return
      }
      if (!drag.begin(touch.sign < 0 ? 'close' : 'open', 'page')) return drop()
      touch.taken = true
      touch.from ??= drag.at
    }
    if (e.cancelable) e.preventDefault()
    touch.speed.add(p.clientX, e.timeStamp)
    if (drag.by !== 'page') return drop()
    drag.to((touch.from ?? 0) + dx)
  }
  const end = (e: TouchEvent) => {
    if (!touch || find(e.touches)) return
    const { taken, speed } = touch
    drop()
    if (!taken || drag.by !== 'page') return
    // No click follows a drag, on the scrim or a row of the drawer.
    if (e.cancelable) e.preventDefault()
    drag.release(speed.read(e.timeStamp))
  }
  const giveUp = (wait: boolean) => {
    const t = touch
    drop()
    if (t?.taken && drag.by === 'page') drag.giveUp(wait)
  }
  const cancel = () => giveUp(false)
  // Taken away by the system: its edge gesture may go on with the drag.
  const stolen = () => giveUp(true)
  const out = (fn: (e: TouchEvent) => void) => (e: TouchEvent) => { if (touch?.node instanceof Node && !touch.node.isConnected) fn(e) }
  const onNode: [string, (e: TouchEvent) => void][] = [['touchmove', out(move)], ['touchend', out(end)], ['touchcancel', out(stolen)]]

  window.addEventListener('touchstart', start, { passive: true })
  window.addEventListener('touchmove', move, { passive: false })
  window.addEventListener('touchend', end, { passive: false })
  window.addEventListener('touchcancel', stolen)
  return () => {
    cancel()
    window.removeEventListener('touchstart', start)
    window.removeEventListener('touchmove', move)
    window.removeEventListener('touchend', end)
    window.removeEventListener('touchcancel', stolen)
  }
}

/** What the Android app says of a finger on the drawer; `x` in CSS px from the page's left edge. */
export const DRAWER_DRAG_EVENT = 'opentodo:drawer-drag'
export interface ShellDrawerDrag {
  phase: 'start' | 'move' | 'end' | 'cancel'
  x: number
  /** The finger's travel counts, not its place (a drag that starts beside the strip). */
  from?: number
  /** `end`: px per ms; without it the system has decided, and the drawer opens. */
  velocity?: number
}

/**
 * Follows the app's drags. The event is cancelled where the page has the drawer in hand. The app's touches
 * start at the physical left: right to left, where the drawer is on the other side, it moves nothing.
 */
export function onShellDrawerDrag(drag: DrawerDrag, drags: () => boolean): () => void {
  let mine = false
  const root = document.documentElement
  const on = (e: Event) => {
    const d = (e as CustomEvent<ShellDrawerDrag>).detail
    if (!d) return
    if (d.phase === 'start') mine = drags() && root.dir !== 'rtl' && drag.begin('open', 'app')
    if (!mine) return
    e.preventDefault()
    if (d.phase === 'start' || d.phase === 'move') return drag.to(d.x - (d.from ?? 0))
    mine = false
    if (d.phase === 'end') drag.to(d.x - (d.from ?? 0))
    if (d.phase === 'cancel') return drag.giveUp()
    if (d.velocity === undefined) drag.settle(true)
    else drag.release(d.velocity)
  }
  window.addEventListener(DRAWER_DRAG_EVENT, on)
  return () => window.removeEventListener(DRAWER_DRAG_EVENT, on)
}
