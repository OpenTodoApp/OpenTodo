// A board column dragged by its header to a new place among the sections (GitHub issue #3860).
// Mouse and pen only: on touch a press on the header scrolls the board, and the section menu
// keeps Move left and Move right. The column under the pointer shows a line on the side it lands.
import { useState, type PointerEvent as ReactPointerEvent } from 'react'
import { beginDrag } from '../lib/dnd'
import { moveSectionTo } from '../lib/sections'
import { act } from './actionError'

/** Where a dragged column lands: beside the column `key`, on `side`. */
export interface ColumnDrop { key: string; side: 'before' | 'after' }

/** Presses on these stay theirs: the header's buttons, its menu and the rename field. */
const NOT_A_HANDLE = 'button, a, input, textarea, select, [role="button"], [role="menuitem"], [contenteditable]'

/** The side of the column at `x`, from its box: the left half is before it. */
export function sideOf(x: number, box: { left: number; width: number }): ColumnDrop['side'] {
  return x < box.left + box.width / 2 ? 'before' : 'after'
}

export function useColumnDrag(): { drop: ColumnDrop | null; start: (e: ReactPointerEvent, id: string, name: string) => void } {
  const [drop, setDrop] = useState<ColumnDrop | null>(null)
  function start(e: ReactPointerEvent, id: string, name: string) {
    if (e.pointerType === 'touch' || e.button !== 0 || (e.target as Element).closest(NOT_A_HANDLE)) return
    let current: ColumnDrop | null = null
    beginDrag(e, {
      label: name,
      onMove: (target, x) => {
        const key = target?.startsWith('section:') ? target.slice('section:'.length) : null
        const el = key !== null ? document.querySelector(`[data-column="${CSS.escape(key)}"]`) : null
        // "No section" stays first: a column dropped on it goes first among the sections.
        const next: ColumnDrop | null = key === null || key === id || !el ? null : key === '' ? { key, side: 'after' } : { key, side: sideOf(x, el.getBoundingClientRect()) }
        if (next?.key !== current?.key || next?.side !== current?.side) { current = next; setDrop(next) }
      },
      onDrop: () => {
        if (!current) return
        act(moveSectionTo(id, current.key === '' ? 'top' : current.side === 'before' ? { before: current.key } : { after: current.key }))
      },
      onEnd: () => { current = null; setDrop(null) },
    })
  }
  return { drop, start }
}
