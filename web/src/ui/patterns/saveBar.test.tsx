// @vitest-environment happy-dom
// Save bar and draft (settings-foundation D8): the bar shows only while the draft
// differs from the saved value; Discard restores it; Save is disabled while a
// field is invalid or the form cannot save. The bar never covers the focused field (#2253).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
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
      <input data-name value={d.draft.name} onChange={(e) => d.set({ name: e.target.value })} />
      <button data-below>below</button>
      <SaveBar dirty={d.dirty} onDiscard={d.reset} onSave={() => {}} />
    </div>
  )
}

/** Boxes in the window, by element: the bar sticks to the bottom of a short window, over the form. */
function layOut(boxes: (el: Element) => { top: number; bottom: number } | null) {
  const real = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const b = boxes(this)
    return b ? { ...real.call(this).toJSON(), top: b.top, bottom: b.bottom, height: b.bottom - b.top } as DOMRect : real.call(this)
  })
  const scrollBy = vi.fn()
  Object.defineProperty(document.scrollingElement!, 'scrollBy', { value: scrollBy, configurable: true })
  return scrollBy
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
    afterEach(() => { vi.restoreAllMocks() })

    it('appearing over the field being typed in, it scrolls the field to just above it', async () => {
      const scrollBy = layOut((el) => (el.matches('[data-save-bar]') ? { top: 360, bottom: 414 } : el.matches('[data-name]') ? { top: 332, bottom: 370 } : null))
      await render(<Named saved="My Workspace" />)
      const input = document.querySelector<HTMLInputElement>('[data-name]')!
      input.focus()
      await type(input, 'My Workspace1')
      expect(bar()).not.toBeNull()
      expect(document.activeElement).toBe(input)
      expect(scrollBy).toHaveBeenCalledWith({ top: 370 - 360 + 8, behavior: 'instant' })
    })

    it('leaves the page alone when the field is clear of it, and uncovers a field that takes focus under it', async () => {
      const scrollBy = layOut((el) => (el.matches('[data-save-bar]') ? { top: 360, bottom: 414 } : el.matches('[data-name]') ? { top: 200, bottom: 238 } : el.matches('[data-below]') ? { top: 370, bottom: 400 } : null))
      await render(<Named saved="My Workspace" />)
      const input = document.querySelector<HTMLInputElement>('[data-name]')!
      input.focus()
      await type(input, 'My Workspace1')
      expect(bar()).not.toBeNull()
      expect(scrollBy).not.toHaveBeenCalled()
      document.querySelector<HTMLButtonElement>('[data-below]')!.focus()
      expect(scrollBy).toHaveBeenCalledWith({ top: 400 - 360 + 8, behavior: 'instant' })
    })
  })
})
