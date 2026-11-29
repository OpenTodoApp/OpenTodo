// @vitest-environment happy-dom
// Anchored popovers (OpenSpec change `mobile-layout`, design D1): next to the trigger,
// flipped and shifted to stay inside the viewport, capped to the room they have.
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '../test-utils'
import { Popover } from './Popover'

const MARGIN = 8
const viewport = { width: 768, height: 1024 }
let natural = { width: 224, height: 200 }

// happy-dom has no layout: the panel reports its natural size, held to its max-width and max-height.
const cap = (v: number, max: string) => Math.min(v, Number.parseFloat(max) || Infinity)
const descriptors = { offsetWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth'), offsetHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight') }
beforeEach(() => {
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
  return { r, top, left, bottom: top + el.offsetHeight, right: left + el.offsetWidth, el }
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
    await atLeft.r.unmount()
    const atRight = await placed({ top: 100, bottom: 130, left: 740, right: 760 }, { align: 'start' })
    expect(atRight.right).toBe(viewport.width - MARGIN)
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
})
