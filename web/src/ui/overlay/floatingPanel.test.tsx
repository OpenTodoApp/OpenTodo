// @vitest-environment happy-dom
// A non-modal anchored panel (OpenSpec change floating-surfaces, design D4): drawn in place
// on the overlay surface, closed by a press outside it and its trigger, not by a press inside
// it, on the trigger or inside an overlay opened above it; it moves no focus.
import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render } from '../test-utils'
import { FloatingPanel } from './FloatingPanel'

function Harness({ onClose }: { onClose: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  return (
    <div>
      <input data-field />
      <button ref={button} type="button" data-trigger>Pick</button>
      <FloatingPanel anchor={button} onClose={onClose} className="w-80"><button type="button" data-inside>Today</button></FloatingPanel>
      {createPortal(<div data-overlay-root><button type="button" data-above>Zone</button></div>, document.body)}
    </div>
  )
}

const press = async (el: Element) => { await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })) }) }

describe('FloatingPanel', () => {
  it('is drawn in place on the overlay surface and closes only on a press outside', async () => {
    const onClose = vi.fn()
    const r = await render(<Harness onClose={onClose} />)
    // The focus sits on the trigger (inside); the panel moves none of it.
    const trigger = document.querySelector<HTMLButtonElement>('[data-trigger]')!
    await act(async () => { trigger.focus() })
    const panel = document.querySelector('[data-floating-panel]')!
    expect(panel.className).toContain('surface-overlay')
    expect(panel.className).toContain('fixed')
    // In place: after the trigger in document (Tab) order, not portalled to the body's end.
    expect(document.querySelector('[data-trigger]')!.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.activeElement).toBe(trigger)
    await press(document.querySelector('[data-inside]')!)
    await press(document.querySelector('[data-trigger]')!)
    await press(document.querySelector('[data-above]')!)
    expect(onClose).not.toHaveBeenCalled()
    await press(document.body)
    expect(onClose).toHaveBeenCalledTimes(1)
    await r.unmount()
  })

  it('closes when the focus leaves the panel, the trigger and its scope; Escape inside returns the focus', async () => {
    const onClose = vi.fn()
    function Scoped() {
      const button = useRef<HTMLButtonElement>(null)
      const field = useRef<HTMLInputElement>(null)
      return (
        <>
          <form data-line><input ref={field} data-field /><button ref={button} type="button" data-trigger>Pick</button><button type="button" data-sibling>Label</button>
            <FloatingPanel anchor={button} scope="form[data-line]" returnFocus={field} onClose={onClose}><button type="button" data-inside>Today</button></FloatingPanel>
          </form>
          <button type="button" data-after>Move all to today</button>
        </>
      )
    }
    const r = await render(<Scoped />)
    const $ = (s: string) => document.querySelector<HTMLElement>(s)!
    await press($('[data-field]'))
    await act(async () => { $('[data-sibling]').focus() })
    await act(async () => { $('[data-inside]').focus() })
    expect(onClose).not.toHaveBeenCalled()
    await act(async () => { $('[data-inside]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe($('[data-field]'))
    await act(async () => { $('[data-after]').focus() })
    expect(onClose).toHaveBeenCalledTimes(2)
    await r.unmount()
  })
})
