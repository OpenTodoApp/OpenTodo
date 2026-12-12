// Nearby (OpenSpec change notes-assistant, D4): under an open note, up to three
// notes that share the most distinctive words with it, best first. Nothing is
// drawn when none does. Computed on the device from the Notes page's snapshot.
import { useMemo } from 'react'
import { t } from '../../lib/i18n'
import { firstLineOf } from '../../lib/noteCapture'
import { nearbyIndex, nearbyNotes } from '../../lib/nearbyNotes'
import { useNoteRows } from '../../lib/noteRows'
import { Icon } from '../../ui'
import { navigate } from '../router'

export function NearbyNotes({ noteId }: { noteId: string }) {
  const notes = useNoteRows()
  const index = useMemo(() => nearbyIndex(notes), [notes])
  const hits = useMemo(() => nearbyNotes(index, noteId), [index, noteId])
  const byId = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes])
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
