// @vitest-environment happy-dom
// Anchored popovers (OpenSpec change `mobile-layout`, design D1): next to the trigger,
// flipped and shifted to stay inside the viewport, capped to the room they have.
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '../test-utils'
import { Popover } from './Popover'

// The safe areas (GitHub issue 973), none unless a test sets them.
const safe = vi.hoisted(() => ({ insets: { top: 0, right: 0, bottom: 0, left: 0 } }))
vi.mock('./safeArea', () => ({ safeInsets: () => safe.insets }))
// Chromium and Firefox. happy-dom answers every CSS.supports() with true, so Floating UI
// (which caches the answer) would take it for WebKit and add the visual viewport's offset
// to the trigger's rect, as WebKit needs.
const notWebKit = () => vi.stubGlobal('CSS', { supports: () => false })

const MARGIN = 8
const viewport = { width: 768, height: 1024 }
let natural = { width: 224, height: 200 }

// happy-dom has no layout: the panel reports its natural size, held to its max-width and max-height.
const cap = (v: number, max: string) => Math.min(v, Number.parseFloat(max) || Infinity)
const descriptors = { offsetWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth'), offsetHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight') }
beforeEach(() => {
  notWebKit()
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('min-width'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  Object.defineProperty(document.documentElement, 'clientWidth', { get: () => viewport.width, configurable: true })
  Object.defineProperty(document.documentElement, 'clientHeight', { get: () => viewport.height, configurable: true })
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { get() { const el = this as HTMLElement; return el.dataset.overlay === 'popover' ? cap(natural.width, el.style.maxWidth) : 0 }, configurable: true })
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { get() { const el = this as HTMLElement; return el.dataset.overlay === 'popover' ? cap(natural.height, el.style.maxHeight) : 0 }, configurable: true })
})
afterEach(() => {
  vi.unstubAllGlobals()
  for (const [k, d] of Object.entries(descriptors)) if (d) Object.defineProperty(HTMLElement.prototype, k, d)
  delete (document.documentElement as unknown as { clientWidth?: number }).clientWidth
  delete (document.documentElement as unknown as { clientHeight?: number }).clientHeight
  document.documentElement.removeAttribute('dir')
  Object.assign(viewport, { width: 768, height: 1024 })
  natural = { width: 224, height: 200 }
  safe.insets = { top: 0, right: 0, bottom: 0, left: 0 }
})

type Rect = { top: number; bottom: number; left: number; right: number }
function Anchored({ at, align, anchored }: { at: Rect; align?: 'start' | 'end'; anchored?: boolean }) {
  const anchor = useRef<HTMLButtonElement | null>(null)
  const set = (el: HTMLButtonElement | null) => {
    anchor.current = el
    if (el) el.getBoundingClientRect = () => ({ ...at, x: at.left, y: at.top, width: at.right - at.left, height: at.bottom - at.top, toJSON() {} })
  }
  return (
    <>
      <button ref={set}>Open</button>
      <Popover open onClose={() => {}} anchor={anchor} label="Menu" align={align} anchored={anchored}><p>Items</p></Popover>
    </>
  )
}

const panel = () => document.querySelector<HTMLElement>('[data-overlay="popover"]')!
async function placed(at: Rect, opts: { align?: 'start' | 'end'; anchored?: boolean } = {}) {
  const r = await render(<Anchored at={at} {...opts} />)
  await waitFor(() => panel()?.style.opacity === '1', 'the panel placed')
  const el = panel()
  const top = Number.parseFloat(el.style.top), left = Number.parseFloat(el.style.left)
  return { r, top, left, bottom: top + el.offsetHeight, right: left + el.offsetWidth, width: el.offsetWidth, el }
}

describe('an anchored popover', () => {
  it('opens below its trigger, aligned to the trigger\'s end edge', async () => {
    const p = await placed({ top: 100, bottom: 130, left: 500, right: 540 })
    expect(p.top).toBe(134)
    expect(p.right).toBe(540)
    await p.r.unmount()
  })

  it('stays inside the viewport next to either edge', async () => {
    const atLeft = await placed({ top: 100, bottom: 130, left: 20, right: 50 })
    expect(atLeft.left).toBe(MARGIN)
    expect(atLeft.width).toBe(224) // moved, not narrowed
    await atLeft.r.unmount()
    const atRight = await placed({ top: 100, bottom: 130, left: 740, right: 760 }, { align: 'start' })
    expect(atRight.right).toBe(viewport.width - MARGIN)
    expect(atRight.width).toBe(224)
    await atRight.r.unmount()
  })

  it('flips above its trigger near the bottom edge', async () => {
    const p = await placed({ top: 900, bottom: 930, left: 300, right: 340 })
    expect(p.bottom).toBe(900 - 4)
    expect(p.top).toBeGreaterThanOrEqual(MARGIN)
    await p.r.unmount()
  })

  it('scrolls instead of running off the screen when neither side has room', async () => {
    natural = { width: 224, height: 900 }
    const p = await placed({ top: 300, bottom: 330, left: 300, right: 340 })
    expect(p.top).toBe(334)
    expect(p.bottom).toBe(viewport.height - MARGIN)
    await p.r.unmount()
  })

  it('at 360 px wide stays inside the screen and narrows to fit it', async () => {
    Object.assign(viewport, { width: 360, height: 740 })
    natural = { width: 400, height: 200 }
    const p = await placed({ top: 10, bottom: 40, left: 10, right: 40 }, { anchored: true })
    expect(p.left).toBe(MARGIN)
    expect(p.right).toBe(360 - MARGIN)
    await p.r.unmount()
  })

  it('right to left, end is the trigger\'s left edge (arabic-rtl D3)', async () => {
    document.documentElement.setAttribute('dir', 'rtl')
    const p = await placed({ top: 100, bottom: 130, left: 300, right: 340 })
    expect(p.left).toBe(300)
    await p.r.unmount()
  })

  it('keeps out of the safe areas: a rounded side in landscape, the home indicator (GitHub issue 973)', async () => {
    Object.assign(viewport, { width: 844, height: 390 })
    safe.insets = { top: 0, right: 59, bottom: 21, left: 59 }
    // A menu of a trigger at the left edge starts after the left inset, not 8 px from the glass.
    const atLeft = await placed({ top: 20, bottom: 50, left: 60, right: 90 })
    expect(atLeft.left).toBe(59 + MARGIN)
    await atLeft.r.unmount()
    // Near the right edge it ends before the right inset.
    const atRight = await placed({ top: 20, bottom: 50, left: 780, right: 800 }, { align: 'start' })
    expect(atRight.right).toBe(844 - 59 - MARGIN)
    await atRight.r.unmount()
    // A tall menu stops above the home indicator.
    natural = { width: 224, height: 600 }
    const tall = await placed({ top: 20, bottom: 50, left: 300, right: 340 })
    expect(tall.bottom).toBe(390 - 21 - MARGIN)
    await tall.r.unmount()
  })

  it('places itself again in the next frame after a size change, not inside the ResizeObserver callback', async () => {
    // Placing drops and sets the panel's caps: done inside the callback, it resizes what the
    // observer watches in the same frame, a ResizeObserver loop (WebKit at 768 px, 1.13.0).
    const resized: ResizeObserverCallback[] = []
    vi.stubGlobal('ResizeObserver', class { constructor(cb: ResizeObserverCallback) { resized.push(cb) } observe() {} unobserve() {} disconnect() {} })
    natural = { width: 224, height: 900 }
    const at = { top: 100, bottom: 130, left: 300, right: 340 }
    const p = await placed(at)
    expect(p.el.style.maxHeight).toBe(`${viewport.height - 134 - MARGIN}px`)
    // The trigger's box changes (it is now lower, so the room below it shrinks) and the
    // observer fires: nothing is placed inside the callback, only in the next frame.
    Object.assign(at, { top: 400, bottom: 430 })
    const caps: string[] = []
    const watch = new MutationObserver(() => caps.push(p.el.style.maxHeight))
    watch.observe(p.el, { attributes: true, attributeFilter: ['style'] })
    for (const cb of resized) cb([], {} as ResizeObserver)
    // The callback and the microtasks after it, which a browser runs before it looks for resizes again.
    for (let i = 0; i < 20; i++) await Promise.resolve()
    expect(caps).toEqual([])
    await waitFor(() => p.el.style.maxHeight === `${viewport.height - 434 - MARGIN}px`, 'placed again in the next frame')
    watch.disconnect()
    await p.r.unmount()
  })

  it('is placed in the layout viewport: pinch zoom does not move it', async () => {
    // Next to the left edge: kept 8 px from the layout viewport's edge, not the zoomed-in area's.
    const at = { top: 900, bottom: 930, left: 20, right: 50 }
    const plain = await placed(at)
    expect({ top: plain.top, left: plain.left }).toEqual({ top: 900 - 4 - 200, left: MARGIN })
    await plain.r.unmount()
    const view = document.defaultView!
    const own = Object.getOwnPropertyDescriptor(view, 'visualViewport')
    Object.defineProperty(view, 'visualViewport', { value: { width: 400, height: 500, offsetLeft: 100, offsetTop: 200, scale: 2, addEventListener() {}, removeEventListener() {} }, configurable: true })
    try {
      const zoomed = await placed(at)
      expect({ top: zoomed.top, left: zoomed.left }).toEqual({ top: plain.top, left: plain.left })
      await zoomed.r.unmount()
    } finally {
      if (own) Object.defineProperty(view, 'visualViewport', own)
      else delete (view as unknown as { visualViewport?: unknown }).visualViewport
    }
  })
})
