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
    const field = document.querySelector<HTMLInputElement>('[data-field]')!
    field.focus()
    const panel = document.querySelector('[data-floating-panel]')!
    expect(panel.className).toContain('surface-overlay')
    expect(panel.className).toContain('fixed')
    // In place: after the trigger in document (Tab) order, not portalled to the body's end.
    expect(document.querySelector('[data-trigger]')!.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.activeElement).toBe(field)
    await press(document.querySelector('[data-inside]')!)
    await press(document.querySelector('[data-trigger]')!)
    await press(document.querySelector('[data-above]')!)
    expect(onClose).not.toHaveBeenCalled()
    await press(document.body)
    expect(onClose).toHaveBeenCalledTimes(1)
    await r.unmount()
  })
})
