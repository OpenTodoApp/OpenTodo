// The inline add lines in a tree list (OpenSpec changes add-below, quick-subtask-add,
// subtask-line-tokens): "Add a subtask" under a row and "Add task below". Loaded with the
// first line that opens, not on first load (web/bundle-budget.json).
import { type FormEvent, useEffect, useRef, useState } from 'react'
import type { QuickAddInput } from '../../lib/nlp'
import { Icon } from '../../ui'
import { act } from '../actionError'
import { LineField } from '../LineField'
import { useLineTokens } from '../quickadd/lineTokens'
import { rowIndent } from '../TaskRow'

/**
 * Focuses the add line where it is drawn. The browser's own scroll on focus measured a long
 * list before its rows far away had their height (content-visibility), and sent the list to
 * its bottom after each entry (GitHub issue #3200); the line is shown once laid out instead.
 */
function focusInPlace(el: HTMLElement | null): void {
  if (!el) return
  el.focus({ preventScroll: true })
  requestAnimationFrame(() => { if (el.isConnected && document.activeElement === el) el.scrollIntoView?.({ block: 'nearest' }) })
}

/**
 * An inline add line in a tree list: stays focused for the next entry, Escape (or
 * leaving it empty) closes it. `add` writes one task from the line, read as quick add
 * reads it in `projectId` (subtask-line-tokens); `onClose` hears whether Escape asked
 * for the close, so the line can take its focus back.
 */
export function AddLine({ depth, timeColumn = false, placeholder, label, projectId, projectFixed, add, onClose }: { depth: number; timeColumn?: boolean; placeholder: string; label: string; projectId: string | null; projectFixed: string; add: (input: QuickAddInput) => Promise<unknown>; onClose: (escape: boolean) => void }) {
  const [value, setValue] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)
  const tokens = useLineTokens({ field: ref, value, onValue: setValue, projectId, projectFixed })
  useEffect(() => {
    focusInPlace(ref.current)
  }, [])
  async function submit(e: FormEvent) {
    e.preventDefault()
    const input = await tokens.take()
    if (!input) return
    setValue('')
    await add(input)
    focusInPlace(ref.current)
  }
  return (
    // Laid out like a row being edited in place (issue 1980): the row's padding, the "+" in
    // the checkbox's slot and the field at the title column, time column included. The "+"
    // keeps to the field's first line when the title wraps: its box is one line of the field
    // (30 px; 44 px on a touch screen, where a field is at least 44 px tall and its padding
    // keeps one line in the middle, as the one-line input had it). The chips go under the field.
    <form data-add-line onSubmit={(e) => act(submit(e))} className="row-pad flex items-start gap-2 pe-2" style={{ paddingInlineStart: `calc(${rowIndent(depth)} + var(--row-lead))` }}>
      <span aria-hidden className="flex h-7.5 w-5 shrink-0 items-center justify-center text-accent pointer-coarse:h-11"><Icon name="plus" /></span>
      {timeColumn && <span aria-hidden data-row-time="" className="w-(--row-time-w) shrink-0" />}
      <span className="relative min-w-0 flex-1">
        <LineField
          ref={ref}
          className="ui-input py-1 pointer-coarse:py-[11px]"
          placeholder={placeholder}
          aria-label={label}
          value={value}
          onValue={tokens.change}
          {...tokens.field}
          onKeyDown={(e) => { if (tokens.keys(e)) return; if (e.key === 'Escape') { e.stopPropagation(); onClose(true) } }}
          // Left empty, it closes; not when focus went to the line that took its place
          // (the "Add task below" line moves down after each add, a subtask line opens on a click).
          onBlur={() => { tokens.field.onBlur(); if (!value) requestAnimationFrame(() => { if (!document.activeElement?.closest('[data-add-line], [data-subtask-add-line]')) onClose(false) }) }}
        />
        {tokens.list}
        {tokens.preview}
      </span>
    </form>
  )
}
