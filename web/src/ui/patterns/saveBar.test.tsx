// @vitest-environment happy-dom
// Save bar and draft (settings-foundation D8): the bar shows only while the draft
// differs from the saved value; Discard restores it; Save is disabled while a
// field is invalid or the form cannot save. The bar never covers the focused field (#2253).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, useState } from 'react'
import { click, render, type } from '../test-utils'
import { SaveBar, useDraft } from './SaveBar'

function Form({ saved, onSave, disabledReason }: { saved: { size: number; name: string }; onSave: (v: { size: number; name: string }) => void; disabledReason?: string }) {
  const d = useDraft(saved)
  return (
    <div>
      <button data-edit onClick={() => d.set({ size: d.draft.size + 1 })}>edit</button>
      <button data-bad onClick={() => d.setValid('size', false)}>bad</button>
      <span data-size>{d.draft.size}</span>
      <SaveBar dirty={d.dirty} invalid={d.invalid} disabledReason={disabledReason} onDiscard={d.reset} onSave={() => onSave(d.draft)} />
    </div>
  )
}

function Named({ saved }: { saved: string }) {
  const d = useDraft({ name: saved })
  return (
    <div>
      <nav data-side-scroller style={{ overflowY: 'auto' }}><button data-side>Sidebar</button></nav>
      <div data-scroller style={{ overflowY: 'auto' }}>
        <input data-name value={d.draft.name} onChange={(e) => d.set({ name: e.target.value })} />
        <SaveBar dirty={d.dirty} onDiscard={d.reset} onSave={() => {}} />
      </div>
      <div role="dialog" data-sheet><input data-in-sheet /></div>
    </div>
  )
}

/**
 * A short window, laid out by hand: the scroller fills 0–500 px, the Name field sits at
 * 332–370 px, the bar sticks at the bottom from `bar.top`, and `paint` says what is drawn
 * on top at a point (the bar, where it is, over the scroller's column only).
 */
function shortWindow() {
  const bar = { top: 360 }
  const at: Record<string, [number, number, number, number]> = {
    '[data-scroller]': [0, 500, 240, 1000], '[data-side-scroller]': [0, 500, 0, 220], '[data-name]': [332, 370, 240, 900],
    '[data-side]': [340, 372, 0, 220], '[data-in-sheet]': [340, 372, 300, 700],
  }
  const box = (top: number, bottom: number, left: number, right: number) => ({ top, bottom, left, right, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) }) as DOMRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.matches('[data-save-bar]')) return box(bar.top, 414, 240, 1000)
    const k = Object.keys(at).find((q) => this.matches(q))
    return k ? box(...at[k]) : box(0, 0, 0, 0)
  })
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockImplementation(() => [] as unknown as DOMRectList)
  // The sheet is drawn over everything; the bar over the scroller's column from its top.
  vi.spyOn(document, 'elementFromPoint').mockImplementation((x: number, y: number) => {
    const sheet = document.querySelector('[data-in-sheet]')!
    if (x >= 300 && x <= 700 && y >= 340 && y <= 372 && document.activeElement === sheet) return sheet
    if (x < 220) return document.querySelector('[data-side]')
    if (y >= bar.top && y <= 414 && document.querySelector('[data-save-bar]')) return document.querySelector('[data-save-bar]')
    return document.querySelector('[data-name]')
  })
  // Every scroller a field could move: the page's column, the sidebar's own, and the document.
  const scrollerSpy = (sel: string) => {
    const el = document.querySelector<HTMLElement>(sel)!
    Object.defineProperty(el, 'scrollHeight', { value: 2000, configurable: true })
    Object.defineProperty(el, 'clientHeight', { value: 500, configurable: true })
    return vi.spyOn(el, 'scrollBy').mockImplementation(() => {})
  }
  const scrollBy = scrollerSpy('[data-scroller]')
  const sideScrollBy = scrollerSpy('[data-side-scroller]')
  const pageScrollBy = vi.spyOn(document.scrollingElement!, 'scrollBy').mockImplementation(() => {})
  return { bar, scrollBy, sideScrollBy, pageScrollBy }
}

/** Stands in for ResizeObserver, so a test can say the bar grew. */
function resizes() {
  const seen: (() => void)[] = []
  vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { seen.push(cb) } observe() {} disconnect() {} })
  return () => { for (const cb of seen) act(cb) }
}

function Saving() {
  const [saved, setSaved] = useState({ size: 25, name: 'x' })
  return <Form saved={saved} onSave={setSaved} />
}

const bar = () => document.querySelector('[data-save-bar]')
const btn = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!

describe('SaveBar and useDraft', () => {
  it('shows only while there are unsaved changes, and Discard restores the saved value', async () => {
    await render(<Form saved={{ size: 25, name: 'x' }} onSave={() => {}} />)
    expect(bar()).toBeNull()
    await click(document.querySelector('[data-edit]')!)
    expect(bar()).not.toBeNull()
    expect(document.querySelector('[data-size]')!.textContent).toBe('26')
    await click(btn('Discard'))
    expect(bar()).toBeNull()
    expect(document.querySelector('[data-size]')!.textContent).toBe('25')
  })

  it('Save stores the draft and the bar leaves once the saved value follows', async () => {
    await render(<Saving />)
    await click(document.querySelector('[data-edit]')!)
    await click(btn('Save'))
    expect(bar()).toBeNull()
    expect(document.querySelector('[data-size]')!.textContent).toBe('26')
  })

  it('disables Save while a field is invalid or the form cannot save', async () => {
    const onSave = vi.fn()
    await render(<Form saved={{ size: 25, name: 'x' }} onSave={onSave} />)
    await click(document.querySelector('[data-edit]')!)
    await click(document.querySelector('[data-bad]')!)
    expect(btn('Save').disabled).toBe(true)
    expect(bar()!.textContent).toContain('Fix the highlighted fields to save.')
  })

  it('names why it cannot save', async () => {
    await render(<Form saved={{ size: 25, name: 'x' }} onSave={() => {}} disabledReason="Needs a connection." />)
    await click(document.querySelector('[data-edit]')!)
    expect(btn('Save').disabled).toBe(true)
    expect(bar()!.textContent).toContain('Needs a connection.')
  })

  describe('never covers the focused field (#2253)', () => {
    // The bar's `sticky` class, which the focus-not-obscured check reads.
    let sheet: HTMLStyleElement
    beforeEach(() => { sheet = document.head.appendChild(document.createElement('style')); sheet.textContent = '.sticky { position: sticky; }' })
    afterEach(() => { sheet.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

    const name = () => document.querySelector<HTMLInputElement>('[data-name]')!
    const typeInName = async () => { name().focus(); await type(name(), 'My Workspace1'); return name() }

    it('appearing over the field being typed in, it scrolls the field to just above it', async () => {
      await render(<Named saved="My Workspace" />)
      const { scrollBy } = shortWindow()
      const input = await typeInName()
      expect(bar()).not.toBeNull()
      expect(document.activeElement).toBe(input)
      expect(scrollBy).toHaveBeenCalledWith({ top: 370 - 360 + 8, behavior: 'instant' })
    })

    it('growing over the field, it scrolls the field clear', async () => {
      const grow = resizes()
      await render(<Named saved="My Workspace" />)
      const { bar: at, scrollBy } = shortWindow()
      at.top = 380
      await typeInName()
      expect(bar()).not.toBeNull()
      expect(scrollBy).not.toHaveBeenCalled()
      at.top = 360
      grow()
      expect(scrollBy).toHaveBeenCalledWith({ top: 370 - 360 + 8, behavior: 'instant' })
    })

    it('leaves the page alone for focus outside its column or in a sheet over it', async () => {
      await render(<Named saved="My Workspace" />)
      const { scrollBy, sideScrollBy, pageScrollBy } = shortWindow()
      for (const sel of ['[data-side]', '[data-in-sheet]']) {
        await type(name(), 'My Workspace')
        expect(bar()).toBeNull()
        // A change while the focus is elsewhere (a field in a sheet, the sidebar): the bar
        // appears beside it or under the sheet, and nothing moves.
        const el = document.querySelector<HTMLElement>(sel)!
        el.focus()
        await type(name(), 'My Workspace2')
        expect(bar()).not.toBeNull()
        expect(document.activeElement).toBe(el)
        expect(scrollBy).not.toHaveBeenCalled()
        expect(sideScrollBy).not.toHaveBeenCalled()
        expect(pageScrollBy).not.toHaveBeenCalled()
      }
    })
  })
})
