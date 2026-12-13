// Nearby (OpenSpec change notes-assistant, D4): under an open note, up to three
// notes that share the most distinctive words with it, best first. Nothing is
// drawn when none does. Computed on the device from the Notes page's snapshot, in
// idle moments after the note paints: reading every note's words in the render held
// the note and its Linked references back by a fifth of a second on the notes fixture
// (issue #2326). A new snapshot reuses the words of every note whose text is the same.
import { useEffect, useMemo, useRef, useState } from 'react'
import { inIdleSlices } from '../../lib/idleSlices'
import { t } from '../../lib/i18n'
import { firstLineOf } from '../../lib/noteCapture'
import { nearbyBuilder, nearbyNotes, type NearbyIndex, type NearbyInput } from '../../lib/nearbyNotes'
import { useNoteRows } from '../../lib/noteRows'
import { Icon } from '../../ui'
import { navigate } from '../router'

/** Work in one idle moment, in ms. */
const SLICE_MS = 8

/**
 * The Nearby index of `notes`, built in idle slices; null until the first is built, then
 * the last one built while a newer snapshot's is under way.
 */
function useNearbyIndex(notes: readonly NearbyInput[]): NearbyIndex | null {
  const [index, setIndex] = useState<NearbyIndex | null>(null)
  const last = useRef<NearbyIndex | null>(null)
  useEffect(() => {
    const b = nearbyBuilder(notes, last.current)
    return inIdleSlices((spent) => !b.step(spent), () => { last.current = b.index; setIndex(b.index) }, SLICE_MS)
  }, [notes])
  return index
}

export function NearbyNotes({ noteId }: { noteId: string }) {
  const notes = useNoteRows()
  const index = useNearbyIndex(notes)
  const byId = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes])
  // An index a snapshot behind may name a note that has since gone to the Trash.
  const hits = useMemo(() => (index ? nearbyNotes(index, noteId).filter((h) => byId.get(h.id) && !byId.get(h.id)!.deleted_at) : []), [index, noteId, byId])
  if (hits.length === 0) return null
  return (
    <section aria-label={t('Nearby')} className="linked-refs" data-nearby-notes={noteId}>
      <h2 className="linked-refs__head">{t('Nearby')}</h2>
      <ul className="space-y-0.5">
        {hits.map((h) => {
          const n = byId.get(h.id)!
          const name = n.title.trim() || firstLineOf(n.description) || t('Untitled note')
          return (
            <li key={h.id}>
              <button type="button" onClick={() => navigate({ view: 'notes', id: h.id })} data-nearby-note={h.id}
                className="flex min-h-8 w-full items-center gap-2 rounded-control px-2 text-start hover:bg-sunken pointer-coarse:min-h-12 dark:hover:bg-raised">
                <Icon name="notebook-pen" size="sm" className="shrink-0 text-faint" />
                <span className="user-text min-w-0 flex-1 truncate text-body text-default">{name}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
