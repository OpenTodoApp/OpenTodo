// A note's versions (OpenSpec change note-versions, design D1 to D3): the versions the
// server keeps of the note's text, newest first, each with who wrote it, from which
// device and when; the chosen one shown as a line diff against the note as it is now,
// and Restore this version, which writes that text back as a new edit (one Undo away,
// and itself a version). Read from the server's history, so it needs a connection.
// Lazy chunk: the note's menu loads it.
import { useEffect, useMemo, useState } from 'react'
import { fetchHistory, deviceLabel } from '../../lib/history'
import { toVersions, type Version } from '../../lib/historyVersions'
import { lineDiff } from '../../lib/lineDiff'
import { noteText } from '../../lib/noteList'
import { getDeviceId, mutate } from '../../lib/ops'
import { isNetworkError } from '../../lib/api'
import { useMembershipMap } from '../../lib/localData'
import { useMe } from '../../lib/sharing'
import { t } from '../../lib/i18n'
import type { Note } from '../../lib/types'
import { Button, Dialog, DialogFooter, ErrorText, Skeleton } from '../../ui'
import { act } from '../actionError'
import { useDateTimeFormat } from '../DateTimePrefsProvider'

/** The text fields of a note: a plain-text write and the mergeable document. */
const TEXT_FIELDS = new Set(['description', 'notes_doc'])

export interface NoteVersion {
  id: string
  ts: number
  userId: string
  device: string
  device_label?: string
  text: string
}

/**
 * The versions of a note's text, newest first (D1): the readable versions of its history
 * (edits of one person on one device within minutes are one version) that changed the
 * text, each with the text it left. A document is read through its Markdown projection.
 */
export function textVersions(versions: readonly Version[], project: (doc: string) => string): NoteVersion[] {
  const out: NoteVersion[] = []
  for (const v of versions) {
    const change = v.changes.filter((c) => TEXT_FIELDS.has(c.field) && !c.lost).at(-1)
    if (!change) continue
    const value = typeof change.to === 'string' ? change.to : ''
    const text = change.field === 'notes_doc' ? project(value) : value
    out.push({ id: v.id, ts: v.ts, userId: v.userId, device: v.device, device_label: v.device_label, text })
  }
  return out
}

type Load = 'loading' | 'ready' | 'offline' | 'error'

/** The note's text versions from the server's history, newest first (D1); shared with the note's Details (notes-studio D3). */
export function useNoteVersions(id: string): { state: Load; versions: NoteVersion[] } {
  const [state, setState] = useState<Load>('loading')
  const [versions, setVersions] = useState<NoteVersion[]>([])
  useEffect(() => {
    let live = true
    setState('loading')
    void (async () => {
      try {
        const [page, rich] = await Promise.all([fetchHistory('note', id), import('../../lib/richtext')])
        if (!live) return
        setVersions(textVersions(toVersions(page.changeSets), rich.projectDoc))
        setState('ready')
      } catch (err) {
        if (live) setState(isNetworkError(err) ? 'offline' : 'error')
      }
    })()
    return () => { live = false }
  }, [id])
  return { state, versions }
}

/** Who wrote a version, from which device. */
export function useVersionAuthor(): (v: NoteVersion) => string {
  const memberships = useMembershipMap()
  const me = useMe()
  const [device, setDevice] = useState('')
  useEffect(() => { void getDeviceId().then(setDevice) }, [])
  return (v) => deviceLabel(v, device, me ?? undefined, [...memberships.values()])
}

export default function NoteVersionsDialog({ note, editable, onClose, start }: { note: Note; editable: boolean; onClose: () => void; /** The version to show first (its id); the newest when absent. */ start?: string }) {
  const dt = useDateTimeFormat()
  const { state, versions } = useNoteVersions(note.id)
  const [picked, setChosen] = useState<number | null>(null)
  const chosen = picked ?? Math.max(0, versions.findIndex((v) => v.id === start))
  const who = useVersionAuthor()
  const now = noteText(note)
  const version = versions[chosen]
  const diff = useMemo(() => (version ? lineDiff(version.text, now) : []), [version, now])
  const same = !!version && version.text === now
  const restore = () => {
    if (!version) return
    act(mutate('note', note.id, { description: version.text }))
    onClose()
  }
  return (
    <Dialog title={t('Versions')} onClose={onClose} size="xl" testId="note-versions"
      footer={editable && version && (
        <DialogFooter>
          <Button variant="primary" onClick={restore} disabled={same} data-version-restore>{t('Restore this version')}</Button>
        </DialogFooter>
      )}>
      {state === 'loading' && <Skeleton shape="line" count={4} label={t('Loading history')} />}
      {state === 'offline' && <p className="text-meta text-muted">{t('History needs a connection to the server.')}</p>}
      {state === 'error' && <ErrorText>{t('History could not be loaded.')}</ErrorText>}
      {state === 'ready' && versions.length === 0 && <p className="text-meta text-muted">{t('No earlier versions yet.')}</p>}
      {state === 'ready' && versions.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
          <ol aria-label={t('Versions')} className="space-y-0.5 sm:max-h-[60vh] sm:overflow-y-auto" data-version-list>
            {versions.map((v, i) => (
              <li key={v.id}>
                <button type="button" aria-current={i === chosen || undefined} onClick={() => setChosen(i)}
                  className={`w-full rounded-control px-2 py-1.5 text-start ${i === chosen ? 'bg-selected text-strong' : 'text-muted hover:bg-hover'}`} data-version={v.id}>
                  <span className="block text-body">{dt.formatInstant(v.ts, 'datetime')}</span>
                  <span className="block truncate text-meta text-faint">{who(v)}</span>
                </button>
              </li>
            ))}
          </ol>
          <section aria-label={t('Changes since this version')} className="min-w-0 space-y-2">
            <h3 className="text-meta text-muted">{same ? t('The note is the same as this version.') : t('Changes since this version')}</h3>
            <pre className="user-text max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-control bg-sunken p-3 font-sans text-body" data-version-diff>
              {diff.map((l, i) => (
                l.kind === 'same'
                  ? <div key={i} className="text-muted">{l.text || '\u00a0'}</div>
                  : l.kind === 'del'
                    ? <del key={i} className="block bg-danger-soft text-on-danger-soft"><span className="sr-only">{t('Removed:')} </span>{l.text || '\u00a0'}</del>
                    : <ins key={i} className="block bg-success-soft text-on-success-soft no-underline"><span className="sr-only">{t('Added:')} </span>{l.text || '\u00a0'}</ins>
              ))}
            </pre>
          </section>
        </div>
      )}
    </Dialog>
  )
}
