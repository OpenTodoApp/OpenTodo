// Panning a board by dragging its background with a mouse (OpenSpec change board-drag-pan,
// GitHub issue #2258): a press on the board's empty background, not on a card, a column's
// heading or any control, then a move of a few pixels, scrolls the row of columns sideways
// and the column under the press (or the page, when that column does not scroll) up and
// down, like a hand tool. A press without a move stays a click. Touch and pens already
// pan with the finger; cards and columns keep their own drags (lib/dnd).

/** What a press keeps for itself: cards, headings, controls and anything editable. */
const NOT_BACKGROUND = 'button, a, input, textarea, select, label, summary, form, [contenteditable], [role="button"], [role="menuitem"], [draggable="true"], [data-task-id], [data-section-heading], [data-group-header], [data-folded], li'

/** How far the mouse moves before a press pans instead of clicking, in px. */
const SLOP = 4

/** A vertical scroller that can scroll: the column's cards, else the page. */
function verticalOf(start: Element, board: HTMLElement): HTMLElement | null {
  const cards = start.closest<HTMLElement>('[data-column]')?.querySelector<HTMLElement>('[data-edge-scroll="y"]')
  if (cards && cards.scrollHeight > cards.clientHeight) return cards
  return board.closest<HTMLElement>('[data-main-scroller]') ?? (document.scrollingElement as HTMLElement | null)
}

/** Whether a press at `target` lands on the board's empty background. */
export function isBoardBackground(target: EventTarget | null, board: HTMLElement): boolean {
  return target instanceof Element && board.contains(target) && !target.closest(NOT_BACKGROUND)
}

function swallow(e: Event): void {
  e.stopPropagation()
  e.preventDefault()
}

/** A ref callback for a board's scroller (`[data-board]`): drag the background with a mouse to pan. */
export function panBoard(board: HTMLDivElement | null): (() => void) | void {
  if (!board) return
  const down = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !isBoardBackground(e.target, board)) return
    const vertical = verticalOf(e.target as Element, board)
    const x0 = e.clientX, y0 = e.clientY, left0 = board.scrollLeft, top0 = vertical?.scrollTop ?? 0
    let panning = false
    const move = (m: PointerEvent) => {
      const dx = m.clientX - x0, dy = m.clientY - y0
      if (!panning) {
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return
        panning = true
        board.setAttribute('data-panning', '')
        document.getSelection()?.removeAllRanges()
      }
      m.preventDefault()
      board.scrollLeft = left0 - dx
      if (vertical) vertical.scrollTop = top0 - dy
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (!panning) return
      board.removeAttribute('data-panning')
      // The click that ends a pan is not a click on the background; none may follow, so the guard goes after this turn.
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  board.addEventListener('pointerdown', down)
  return () => board.removeEventListener('pointerdown', down)
}
