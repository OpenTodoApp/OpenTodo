// @vitest-environment happy-dom
// Tooltip (OpenSpec change ux-overhaul, design-system "Tooltip primitive").
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Button, IconButton } from './Button'
import { Icon } from './Icon'
import { Menu } from './overlay/Menu'
import { render, waitFor } from './test-utils'
import { keyPress } from '../lib/focusSource'
import { Tooltip } from './Tooltip'
import { TruncatedText } from './TruncatedText'

const tip = () => document.querySelector<HTMLElement>('[role="tooltip"]')

function mockPointer(coarse: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: coarse && q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }))
}

beforeEach(() => { vi.useFakeTimers(); mockPointer(false) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

// React derives onPointerEnter/Leave from pointerover/pointerout and onFocus/onBlur from focusin/focusout.
async function pointer(el: Element, type: 'pointerenter' | 'pointerleave', pointerType = 'mouse') {
  const name = type === 'pointerenter' ? 'pointerover' : 'pointerout'
  await act(async () => { el.dispatchEvent(new (window.PointerEvent ?? MouseEvent)(name, { bubbles: true, pointerType } as PointerEventInit)) })
}
async function focus(el: Element, type: 'focus' | 'blur') {
  await act(async () => { el.dispatchEvent(new FocusEvent(type === 'focus' ? 'focusin' : 'focusout', { bubbles: true })) })
}
const advance = (ms: number) => act(async () => { vi.advanceTimersByTime(ms) })

describe('Tooltip', () => {
  it('opens after the hover delay with the label and shortcut, and closes when the pointer leaves', async () => {
    const r = await render(<Tooltip label="Share project" shortcut="Shift+S"><button>Share</button></Tooltip>)
    const button = r.container.querySelector('button')!
    await pointer(button, 'pointerenter')
    expect(tip()).toBeNull()
    await advance(399)
    expect(tip()).toBeNull()
    await advance(1)
    expect(tip()!.textContent).toContain('Share project')
    expect(tip()!.querySelector('kbd')!.textContent).toBe('Shift+S')
    expect(button.getAttribute('aria-describedby')).toBe(tip()!.id)
    await pointer(button, 'pointerleave')
    expect(tip()).toBeNull()
    expect(button.getAttribute('aria-describedby')).toBeNull()
    await r.unmount()
  })

  it('opens at once on focus and closes on Escape and on blur', async () => {
    const r = await render(<Tooltip label="Notifications"><button>Bell</button></Tooltip>)
    const button = r.container.querySelector('button')!
    await focus(button, 'focus')
    expect(tip()).toBeTruthy()
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })
    expect(tip()).toBeNull()
    await focus(button, 'focus')
    expect(tip()).toBeTruthy()
    await focus(button, 'blur')
    expect(tip()).toBeNull()
    await r.unmount()
  })

  it('does not open from a touch pointer or on a coarse-pointer device', async () => {
    const r = await render(<Tooltip label="Close"><button>×</button></Tooltip>)
    const button = r.container.querySelector('button')!
    await pointer(button, 'pointerenter', 'touch')
    await advance(1000)
    expect(tip()).toBeNull()
    mockPointer(true)
    await pointer(button, 'pointerenter')
    await advance(1000)
    expect(tip()).toBeNull()
    await r.unmount()
  })

  // A tap in a browser: the pointer is down and up before the mousedown that moves focus.
  const press = (el: Element, type: string, pointerType: string) => act(async () => { el.dispatchEvent(new (window.PointerEvent ?? MouseEvent)(type, { bubbles: true, pointerType } as PointerEventInit)) })
  const key = (k: string, target: EventTarget = document.body) => act(async () => { target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })) })

  it('does not open on the focus a tap leaves on the control, only on keyboard focus (issues 169, 1362)', async () => {
    mockPointer(true)
    const r = await render(<Tooltip label="Open menu"><button>≡</button></Tooltip>)
    const button = r.container.querySelector('button')!
    await pointer(button, 'pointerenter', 'touch')
    await press(button, 'pointerdown', 'touch')
    await press(button, 'pointerup', 'touch')
    await pointer(button, 'pointerleave', 'touch')
    await focus(button, 'focus')
    await advance(1000)
    expect(tip()).toBeNull()
    // Focus the page gives back after the tap (a sheet closed) is not keyboard focus either.
    await focus(button, 'blur')
    await focus(button, 'focus')
    expect(tip()).toBeNull()
    // Enter from the on-screen keyboard does not count; scripted keys are never a hardware keyboard.
    const field = document.createElement('input')
    document.body.append(field)
    await focus(button, 'blur')
    await key('Enter', field)
    await focus(button, 'focus')
    expect(tip()).toBeNull()
    field.remove()
    await r.unmount()
  })

  it('a key press on a touch-first device counts only when an on-screen keyboard cannot make it', () => {
    const field = document.createElement('input')
    const k = (init: Partial<KeyboardEvent>) => ({ isTrusted: true, key: 'a', keyCode: 65, isComposing: false, ctrlKey: false, metaKey: false, altKey: false, target: document.body, ...init }) as KeyboardEvent
    expect(keyPress(k({ key: 'Enter', target: field }), true)).toBe(false)
    expect(keyPress(k({ key: 'Tab', target: field }), true)).toBe(true)
    expect(keyPress(k({ key: 'j' }), true)).toBe(true)
    expect(keyPress(k({ key: 'Enter', target: field }), false)).toBe(true)
  })

  it('does not open on the focus a mouse click gives; Tab afterwards shows the tip', async () => {
    const r = await render(<Tooltip label="Open menu"><button>≡</button></Tooltip>)
    const button = r.container.querySelector('button')!
    await pointer(button, 'pointerenter')
    await advance(400)
    expect(tip()).toBeTruthy()
    await press(button, 'pointerdown', 'mouse')
    expect(tip()).toBeNull()
    await focus(button, 'focus')
    await press(button, 'pointerup', 'mouse')
    await advance(1000)
    expect(tip()).toBeNull()
    await focus(button, 'blur')
    await key('Tab')
    await focus(button, 'focus')
    expect(tip()!.textContent).toBe('Open menu')
    await r.unmount()
  })

  it('IconButton carries one by default and no native title', async () => {
    const r = await render(<IconButton icon="x" label="Close" />)
    const button = r.container.querySelector('button')!
    expect(button.getAttribute('aria-label')).toBe('Close')
    expect(button.getAttribute('title')).toBeNull()
    await focus(button, 'focus')
    expect(tip()!.textContent).toBe('Close')
    await r.unmount()
  })

  it('an icon-only menu trigger carries its name; a text trigger does not (issue 528)', async () => {
    const r = await render(<><Menu kind="menu" label="Filter" trigger={<Icon name="filter" />}>{null}</Menu><Menu kind="menu" label="View actions" trigger="More">{null}</Menu></>)
    const [icon, text] = r.container.querySelectorAll('button')
    await pointer(icon, 'pointerenter')
    await advance(500)
    expect(tip()!.textContent).toBe('Filter')
    await pointer(icon, 'pointerleave')
    await advance(500)
    await pointer(text, 'pointerenter')
    await advance(500)
    expect(tip()).toBeNull()
    await r.unmount()
  })

  it('hands back what the child\'s click handler returns: a kit Button stays busy while its promise runs', async () => {
    let finish: () => void = () => {}
    const r = await render(<Tooltip label="Sync now"><Button onClick={() => new Promise<void>((done) => { finish = done })}>Sync</Button></Tooltip>)
    const button = r.container.querySelector('button')!
    await act(async () => { button.click() })
    expect(button.getAttribute('aria-busy')).toBe('true')
    await act(async () => { finish() })
    expect(button.getAttribute('aria-busy')).toBeNull()
    await r.unmount()
  })
})

describe('TruncatedText (ux-fixes-phone D2)', () => {
  function measure(scroll: number, client: number) {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(scroll)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(client)
  }
  afterEach(() => { vi.restoreAllMocks() })

  it('leaves text that fits plain: no tab stop, no tip', async () => {
    measure(80, 80)
    const r = await render(<TruncatedText text="Garden" />)
    const el = r.container.querySelector('span')!
    expect(el.textContent).toBe('Garden')
    expect(el.hasAttribute('tabindex')).toBe(false)
    expect(el.hasAttribute('data-tip')).toBe(false)
    await pointer(el, 'pointerenter')
    await advance(500)
    expect(tip()).toBeNull()
    await r.unmount()
  })

  it('makes cut text focusable and shows the whole text in the tip on focus', async () => {
    measure(300, 100)
    const r = await render(<TruncatedText as="h1" text="Home renovation with a rather long project name" />)
    const el = r.container.querySelector('h1')!
    expect(el.getAttribute('tabindex')).toBe('0')
    expect(el.getAttribute('data-tip')).toBe('Home renovation with a rather long project name')
    await focus(el, 'focus')
    expect(tip()!.textContent).toBe('Home renovation with a rather long project name')
    await r.unmount()
  })

  it('wrap="phone" takes the two-line phone rule instead of the one-line cut (phone-titles-everywhere)', async () => {
    measure(80, 80)
    const r = await render(<><TruncatedText text="Garden" /><TruncatedText as="p" wrap="phone" text="Paint the fence" /></>)
    expect(r.container.querySelector('span')!.className).toMatch(/(^| )truncate( |$)/)
    const p = r.container.querySelector('p')!
    expect(p.className).toMatch(/(^| )title-phone( |$)/)
    expect(p.className).not.toMatch(/(^| )truncate( |$)/)
    await r.unmount()
  })

  it('moves back inside the viewport when its own size changes after it opened (a web font arriving)', async () => {
    let resized: ((entries: unknown[]) => void) | null = null
    vi.stubGlobal('ResizeObserver', class { constructor(cb: (entries: unknown[]) => void) { resized = cb } observe() {} unobserve() {} disconnect() {} })
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 375, configurable: true })
    let width = 70
    const offset = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { get() { return (this as HTMLElement).getAttribute('role') === 'tooltip' ? width : 0 }, configurable: true })
    try {
      const r = await render(<Tooltip label="Formatting"><button>B</button></Tooltip>)
      const button = r.container.querySelector('button')!
      button.getBoundingClientRect = () => ({ top: 10, bottom: 42, left: 335, right: 367, width: 32, height: 32, x: 335, y: 10, toJSON() {} })
      await focus(button, 'focus')
      // Against the right edge: left = 375 - 70 - 8.
      expect(tip()!.style.left).toBe('297px')
      // The font arrives and the tip grows; without a new placement it would run past the edge.
      width = 82
      // Placed again in the next frame, not inside the observer's callback (a ResizeObserver loop otherwise).
      await act(async () => { resized?.([]) })
      expect(tip()!.style.left).toBe('297px')
      await act(async () => { vi.advanceTimersToNextFrame() })
      expect(tip()!.style.left).toBe('285px')
      await r.unmount()
    } finally {
      if (offset) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offset)
      delete (document.documentElement as unknown as { clientWidth?: number }).clientWidth
    }
  })

  it('beside its control goes to the control\'s left right to left (arabic-rtl D3)', async () => {
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 1280, configurable: true })
    const offset = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { get() { return (this as HTMLElement).getAttribute('role') === 'tooltip' ? 100 : 0 }, configurable: true })
    document.documentElement.setAttribute('dir', 'rtl')
    try {
      const r = await render(<Tooltip label="Inbox" side="right"><button>I</button></Tooltip>)
      const button = r.container.querySelector('button')!
      button.getBoundingClientRect = () => ({ top: 100, bottom: 132, left: 1000, right: 1032, width: 32, height: 32, x: 1000, y: 100, toJSON() {} })
      await focus(button, 'focus')
      await waitFor(() => tip()!.style.left !== '-9999px', 'the tip placed')
      // 6 px to the left of the control: 1000 - 6 - 100.
      expect(tip()!.style.left).toBe('894px')
      await r.unmount()
    } finally {
      document.documentElement.removeAttribute('dir')
      if (offset) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offset)
      delete (document.documentElement as unknown as { clientWidth?: number }).clientWidth
    }
  })

  it('a disabled Tooltip never opens', async () => {
    const r = await render(<Tooltip label="Rename" disabled><button>Garden</button></Tooltip>)
    const button = r.container.querySelector('button')!
    await focus(button, 'focus')
    expect(tip()).toBeNull()
    await r.unmount()
  })
})

// By touch a tip has no hover: on something that is not a control a tap opens it (OpenSpec change tooltip-tap).
describe('a tooltip on something that is not a control, by touch', () => {
  const down = (el: EventTarget) => act(async () => { el.dispatchEvent(new (window.PointerEvent ?? MouseEvent)('pointerdown', { bubbles: true, pointerType: 'touch' } as PointerEventInit)) })
  const tap = async (el: Element) => { await down(el); await act(async () => { (el as HTMLElement).click() }) }

  it('opens on a tap, at once, and closes on a second tap', async () => {
    mockPointer(true)
    const r = await render(<Tooltip label="Not yet synced"><span tabIndex={0}>(pending)</span></Tooltip>)
    const word = r.container.querySelector('span')!
    await tap(word)
    expect(tip()?.textContent).toBe('Not yet synced')
    await tap(word)
    expect(tip()).toBeNull()
    await r.unmount()
  })

  it('closes on a press anywhere else, on a scroll and on Escape', async () => {
    mockPointer(true)
    const r = await render(<div><Tooltip label="Firefox on Linux"><span tabIndex={0}>Firefox</span></Tooltip><p>elsewhere</p></div>)
    const word = r.container.querySelector('span')!
    await tap(word)
    expect(tip()).not.toBeNull()
    await down(r.container.querySelector('p')!)
    expect(tip()).toBeNull()
    await tap(word)
    await act(async () => { window.dispatchEvent(new Event('scroll')) })
    expect(tip()).toBeNull()
    await tap(word)
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(tip()).toBeNull()
    await r.unmount()
  })

  it('does not open on a control or inside one: the tap is the control\'s', async () => {
    mockPointer(true)
    const r = await render(
      <div>
        <Tooltip label="Close"><button>×</button></Tooltip>
        <button data-outer><Tooltip label="Two labels share this name"><span>duplicate</span></Tooltip></button>
      </div>,
    )
    await tap(r.container.querySelector('button')!)
    expect(tip()).toBeNull()
    await tap(r.container.querySelector('[data-outer] span')!)
    expect(tip()).toBeNull()
    await r.unmount()
  })

  it('does not open on a click with a mouse', async () => {
    const r = await render(<Tooltip label="Not yet synced"><span tabIndex={0}>(pending)</span></Tooltip>)
    await act(async () => { r.container.querySelector('span')!.click() })
    await advance(1000)
    expect(tip()).toBeNull()
    await r.unmount()
  })

  it('keeps the element\'s own click handler', async () => {
    mockPointer(true)
    const seen = vi.fn()
    const r = await render(<Tooltip label="More"><span tabIndex={0} onClick={seen}>word</span></Tooltip>)
    await tap(r.container.querySelector('span')!)
    expect(seen).toHaveBeenCalledTimes(1)
    await r.unmount()
  })
})

describe('controlled tooltip (calendar-quarter-and-plan-polish D5)', () => {
  it('opens and closes with its open prop only: hover leaves it alone, and it describes its control while open', async () => {
    const r = await render(<Tooltip label="Legend" open={false}><span data-cell>Day</span></Tooltip>)
    const cell = r.container.querySelector('[data-cell]')!
    await pointer(cell, 'pointerenter')
    await advance(500)
    expect(tip()).toBeNull()
    await r.rerender(<Tooltip label="Legend" open><span data-cell>Day</span></Tooltip>)
    expect(tip()!.textContent).toBe('Legend')
    expect(r.container.querySelector('[data-cell]')!.getAttribute('aria-describedby')).toBe(tip()!.id)
    await pointer(r.container.querySelector('[data-cell]')!, 'pointerleave')
    expect(tip()).not.toBeNull()
    await r.unmount()
  })
})
