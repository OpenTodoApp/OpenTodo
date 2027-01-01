// The shared standalone-note title field: the Notes page and the review's inline
// editor use the same timed saves, remote updates and flush on blur/unmount.
import { useEffect, useRef, useState } from 'react'
import { composing } from '../../lib/composeKey'
import { t } from '../../lib/i18n'
import { useMembershipMapOrLoading } from '../../lib/localData'
import { mutate } from '../../lib/ops'
import { canEditTasks, roleOf } from '../../lib/sharing'
import { pushPendingNotes } from '../../lib/sync'
import type { Note } from '../../lib/types'
import { useResetOnChange } from '../../lib/useResetOnChange'
import { act } from '../actionError'

/** Debounce of the title's timed save, as the note editor's (NotesEditor SAVE_MS). */
const TITLE_SAVE_MS = 400

/** Whether the signed-in account may change this note (not a viewer of its shared project). */
export function useNoteEditable(note: Pick<Note, 'project_id'> | null | undefined): boolean {
  const memberships = useMembershipMapOrLoading()
  return !!note && (!note.project_id || (!!memberships && canEditTasks(roleOf(note.project_id, memberships))))
}

export function NoteTitleInput({ note, readOnly, autoFocus, size = 'page', onEscape }: { note: Note; readOnly: boolean; autoFocus: boolean; size?: 'page' | 'review' | 'resurface'; onEscape?: () => void }) {
  const [value, setValue] = useState(note.title)
  const focused = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dirty = useRef(false)
  // Another device's title arrives while the field is not being edited. The
  // title this field saved comes back trimmed: keep the typed text, or a space
  // typed before the pause would vanish and the next word stick to the last (#2429).
  useResetOnChange([note.id, note.title], () => {
    if (note.title === value.trim()) return
    if (!focused.current || !dirty.current) setValue(note.title)
  })
  const save = (push: 'now' | 'deferred') => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (!dirty.current) return void (push === 'now' && pushPendingNotes())
    dirty.current = false
    act(mutate('note', note.id, { title: value.trim() }, { push }))
  }
  const saveRef = useRef(save)
  saveRef.current = save
  useEffect(() => () => saveRef.current('now'), [note.id])
  const textSize = size === 'page' ? 'text-h1' : size === 'review' ? 'text-h3' : 'text-h2'
  if (readOnly) return <h2 className={size === 'page' ? 'note-title user-text' : `user-text ${textSize} text-strong`} data-note-title-field>{note.title.trim() || t('Untitled note')}</h2>
  return (
    // A textarea one line tall that grows with the title, so a long title wraps instead of scrolling (notes-foglio D2).
    <textarea rows={1} className={`user-text block w-full min-w-0 resize-none overflow-hidden bg-transparent [field-sizing:content] placeholder:text-faint ${size === 'page' ? 'note-title' : `rounded-control py-1 ${textSize} font-semibold text-strong focus-visible:outline-2 focus-visible:outline-focus`}`}
      aria-label={t('Title')} placeholder={t('Untitled note')} value={value} maxLength={500} autoFocus={autoFocus} data-note-title-field
      onFocus={() => { focused.current = true }}
      onChange={(e) => {
        setValue(e.target.value.replace(/[\r\n]+/g, ' '))
        dirty.current = true
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => saveRef.current('deferred'), TITLE_SAVE_MS)
      }}
      onKeyDown={(e) => {
        if (composing(e)) return
        if (e.key === 'Escape' && onEscape) { e.preventDefault(); save('now'); onEscape(); return }
        // Enter moves on to the note, as a title does.
        if (e.key === 'Enter') { e.preventDefault(); (e.currentTarget.closest('[data-note-form]')?.querySelector('.notes-editor') as HTMLElement | null)?.focus() }
      }}
      onBlur={() => { focused.current = false; save('now') }} />
  )
}
