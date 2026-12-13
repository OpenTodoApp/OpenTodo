// @vitest-environment happy-dom
// Dragging a board's background with a mouse pans it (OpenSpec change board-drag-pan, GitHub issue #2258).
import { afterEach, describe, expect, it } from 'vitest'
import { isBoardBackground, panBoard } from './boardPan'

function board() {
  document.body.innerHTML = `
    <main data-main-scroller>
      <div data-board>
        <section data-column="a"><div data-section-heading="a"><span>Doing</span></div>
          <ul data-edge-scroll="y"><li data-task-id="t1"><button>Card</button></li></ul>
          <div data-empty></div>
        </section>
      </div>
    </main>`
  const el = document.querySelector<HTMLDivElement>('[data-board]')!
  const cards = el.querySelector<HTMLElement>('[data-edge-scroll="y"]')!
  const main = document.querySelector<HTMLElement>('[data-main-scroller]')!
  // happy-dom lays nothing out: give the scrollers room to scroll.
  for (const s of [el, cards, main]) {
    Object.defineProperty(s, 'scrollHeight', { value: 1000, configurable: true })
    Object.defineProperty(s, 'clientHeight', { value: 100, configurable: true })
  }
  el.scrollLeft = 200
  cards.scrollTop = 300
  const stop = panBoard(el)
  return { el, cards, main, stop }
}

const press = (target: Element, type: string, x: number, y: number, pointerType = 'mouse') =>
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType, button: 0 }))

afterEach(() => { document.body.innerHTML = '' })

describe('panning a board with the mouse', () => {
  it('drags the background: the row sideways and the column under the press up and down', () => {
    const { el, cards, stop } = board()
    const bg = el.querySelector('[data-empty]')!
    press(bg, 'pointerdown', 100, 100)
    press(window as unknown as Element, 'pointermove', 60, 70)
    expect(el.hasAttribute('data-panning')).toBe(true)
    expect(el.scrollLeft).toBe(240)
    expect(cards.scrollTop).toBe(330)
    press(window as unknown as Element, 'pointerup', 60, 70)
    expect(el.hasAttribute('data-panning')).toBe(false)
    // Moves after the release do nothing.
    press(window as unknown as Element, 'pointermove', 0, 0)
    expect(el.scrollLeft).toBe(240)
    if (stop) stop()
  })

  it('leaves cards, headings and controls to their own presses, and touch to the browser', () => {
    const { el, stop } = board()
    expect(isBoardBackground(el.querySelector('[data-task-id] button'), el)).toBe(false)
    expect(isBoardBackground(el.querySelector('[data-section-heading] span'), el)).toBe(false)
    expect(isBoardBackground(el.querySelector('[data-empty]'), el)).toBe(true)
    expect(isBoardBackground(el, el)).toBe(true)
    press(el.querySelector('[data-task-id]')!, 'pointerdown', 100, 100)
    press(window as unknown as Element, 'pointermove', 0, 0)
    expect(el.scrollLeft).toBe(200)
    press(window as unknown as Element, 'pointerup', 0, 0)
    press(el.querySelector('[data-empty]')!, 'pointerdown', 100, 100, 'touch')
    press(window as unknown as Element, 'pointermove', 0, 0)
    expect(el.scrollLeft).toBe(200)
    press(window as unknown as Element, 'pointerup', 0, 0)
    if (stop) stop()
  })

  it('a press without a move stays a click', () => {
    const { el, stop } = board()
    let clicks = 0
    el.addEventListener('click', () => { clicks++ })
    const bg = el.querySelector('[data-empty]')!
    press(bg, 'pointerdown', 100, 100)
    press(window as unknown as Element, 'pointermove', 102, 101)
    press(window as unknown as Element, 'pointerup', 102, 101)
    bg.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(clicks).toBe(1)
    expect(el.scrollLeft).toBe(200)
    if (stop) stop()
  })
})
