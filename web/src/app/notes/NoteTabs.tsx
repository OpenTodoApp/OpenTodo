// The notes left open, as tabs over the docked note (OpenSpec change notes-foglio, design D3).
// The open note is always a tab; a tab names its note by the title it has now, and a
// note gone or out of reach drops out. Arrow keys move between tabs (the tablist pattern).
import { useEffect, useSyncExternalStore, type KeyboardEvent } from 'react'
import { t } from '../../lib/i18n'
import { closeNoteTab, noteTabs, openNoteTab, subscribeNoteTabs } from '../../lib/noteTabs'
import { useNoteRows } from '../../lib/noteRows'
import { firstLineOf } from '../../lib/noteCapture'
import { Icon } from '../../ui'
import { navigate } from '../router'

export function NoteTabs({ current, hideAlone = false }: { current: string; /** The note page (notes-atlas D1): no row for the open note alone, its title is right below. */ hideAlone?: boolean }) {
  const ids = useSyncExternalStore(subscribeNoteTabs, noteTabs, noteTabs)
  const notes = useNoteRows()
  useEffect(() => openNoteTab(current), [current])
  const byId = new Map(notes.map((n) => [n.id, n]))
  const shown = ids.filter((id) => id === current || (byId.has(id) && !byId.get(id)!.deleted_at))
  const titleOf = (id: string) => {
    const n = byId.get(id)
    return n?.title.trim() || (n ? firstLineOf(n.description ?? '') : '') || t('Untitled note')
  }
  const open = (id: string) => navigate({ view: 'notes', id })
  const close = (id: string) => {
    const next = closeNoteTab(id)
    if (id === current) navigate(next ? { view: 'notes', id: next } : { view: 'notes' })
  }
  const onKey = (e: KeyboardEvent, at: number) => {
    // Delete closes the tab in focus: the close button is for the pointer, so the tablist holds only tabs (axe aria-required-children).
    if (e.key === 'Delete' && shown.length > 1) {
      e.preventDefault()
      close(shown[at])
      return
    }
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const dir = getComputedStyle(e.currentTarget).direction === 'rtl' ? -step : step
    const next = shown[(at + dir + shown.length) % shown.length]
    open(next)
  }
  if (hideAlone && shown.length < 2) return null
  return (
    <div role="tablist" aria-label={t('Open notes')} className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto" data-note-tabs>
      {shown.map((id, i) => {
        const selected = id === current
        const title = titleOf(id)
        return (
          <div key={id} role="presentation" className={`group/tab flex min-w-0 max-w-44 shrink items-center rounded-control ${selected ? 'bg-selected text-strong' : 'text-muted hover:bg-hover'}`} data-note-tab={id}>
            <button type="button" role="tab" aria-selected={selected} tabIndex={selected ? 0 : -1}
              className="min-w-0 truncate px-2 py-1 text-meta focus-visible:outline-2 focus-visible:outline-focus"
              onClick={() => open(id)} onKeyDown={(e) => onKey(e, i)}>{title}</button>
            {shown.length > 1 && (
              <button type="button" aria-hidden="true" tabIndex={-1} onClick={() => close(id)}
                className={`me-0.5 flex size-6 shrink-0 items-center justify-center rounded-control text-faint hover:text-strong ${selected ? '' : 'opacity-0 group-hover/tab:opacity-100 focus-visible:opacity-100'}`}>
                <Icon name="x" size="xs" />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
