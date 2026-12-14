// Device-local draft persistence for QuickAdd (#2707): survives closing the
// sheet/palette, switching to a view without an add-task field, and page reloads,
// and clears once the task is submitted or the draft is emptied.
import { useEffect, useState } from 'react'
import { readJSON, removeItem, writeJSON } from '../../lib/deviceStorage'
import type { Span } from '../../lib/nlp'

export const QUICK_ADD_DRAFT_KEYS = {
  list: 'ot.quickAddDraft.list',
  sheet: 'ot.quickAddDraft.sheet',
  palette: 'ot.quickAddDraft.palette',
} as const

export interface QuickAddDraft {
  value: string
  notes?: string | null
  dismissed?: Span[]
}

function isSpan(v: unknown): v is Span {
  if (!v || typeof v !== 'object') return false
  const s = v as Record<string, unknown>
  return typeof s.start === 'number' && Number.isFinite(s.start)
    && typeof s.end === 'number' && Number.isFinite(s.end)
    && typeof s.text === 'string'
}

function acceptDraft(v: unknown): QuickAddDraft | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (typeof o.value !== 'string') return null
  const notes = typeof o.notes === 'string' ? o.notes : o.notes === null || o.notes === undefined ? null : undefined
  if (notes === undefined) return null
  if (!o.value && notes === null) return null
  const dismissed = Array.isArray(o.dismissed) ? o.dismissed.filter(isSpan) : []
  return { value: o.value, notes, dismissed }
}

/** Reads the saved draft for `key`, or null when empty, absent, or malformed. */
export function readQuickAddDraft(key: string): QuickAddDraft | null {
  return readJSON<QuickAddDraft | null>(key, null, acceptDraft)
}

/** Saves the draft for `key`, or removes the key when both text and notes are empty. */
export function writeQuickAddDraft(key: string, draft: QuickAddDraft): void {
  const hasNotes = draft.notes !== undefined && draft.notes !== null
  if (!draft.value && !hasNotes) {
    removeItem(key)
    return
  }
  const payload: QuickAddDraft = { value: draft.value }
  if (hasNotes) payload.notes = draft.notes
  if (draft.dismissed?.length) payload.dismissed = draft.dismissed
  writeJSON(key, payload)
}

/** Reads the initial draft once on mount unless an explicit `initialValue` is supplied. */
export function useInitialQuickAddDraft(draftKey: string | undefined, initialValue: string | undefined): QuickAddDraft | null {
  const [initial] = useState(() => (initialValue === undefined && draftKey ? readQuickAddDraft(draftKey) : null))
  return initial
}

/** Persists the current draft to device storage whenever it changes. */
export function useSyncQuickAddDraft(draftKey: string | undefined, value: string, notes: string | null, dismissed: Span[]): void {
  useEffect(() => {
    if (draftKey) writeQuickAddDraft(draftKey, { value, notes, dismissed })
  }, [draftKey, value, notes, dismissed])
}
