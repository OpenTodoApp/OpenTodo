// History tab of the task panel (OpenSpec task-detail-redesign D7; trash-and-history
// "Revision history", "Restore a previous value", "Readable versions", "Readable
// field changes"): change sets from the server's op log as versions with a summary,
// readable diffs and restore. Read live from the server; offline it says so and
// shows nothing stale. Loaded lazily with its tab.
import { ErrorText, Skeleton } from '../../ui'
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { isNetworkError } from '../../lib/api'
import { zoneCity } from '../../lib/dates'
import { useAllLabels, useMemberships, useReferenceNames } from '../../lib/localData'
import { canRestoreField, deviceLabel, fetchHistory, fieldLabel, formatValue, parentRefs, restoreValue } from '../../lib/history'
import { firstDailyNoteVersion, summarizeVersion, toVersions, type Version, type VersionChange } from '../../lib/historyVersions'
import { useOnline } from '../../lib/online'
import { getDeviceId } from '../../lib/ops'
import { memberName, useMe } from '../../lib/sharing'
import { syncNow } from '../../lib/sync'
import type { ChangeSet, Label } from '../../lib/types'
import { PersonAvatar } from '../PersonAvatar'
import { Button } from '../../ui'
import { Badge } from '../../ui'
import { Icon } from '../../ui'
import { ConfirmDialog } from '../../ui'
import { EmptyState } from '../../ui'
import type { HueName } from '../../ui'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { useFieldDefs } from '../useFields'
import { RelativeTime } from './RelativeTime'
import { t, msg, translatedMap, currentLanguage } from '../../lib/i18n'
import { priorityShort } from '../../lib/priority'
import { messageOf } from '../../lib/errorText'

const PRIORITY_HUE: Record<number, HueName> = { 1: 'red', 2: 'orange', 3: 'blue', 4: 'slate' }
const EMPTY_REF = translatedMap<string>({ project_id: msg('Inbox'), parent_id: msg('No parent'), section_id: msg('No section'), assignee_id: msg('Unassigned') })

/** "due date" → "Due date": field names as row labels. */
export function changeLabel(field: string): string {
  const l = field === 'due' ? t('due date') : field === 'description' || field === 'notes_doc' ? t('notes') : field === 'completed_at' ? t('completed')
    : field === 'deleted_at' ? t('deleted') : field === 'estimate_minutes' ? t('estimate') : fieldLabel(field)
  return l[0].toUpperCase() + l.slice(1)
}

export interface HistoryViewProps {
  state: 'idle' | 'loading' | 'offline' | 'error' | 'empty'
  versions: Version[]
  /** Who and where: "You · this device", "Ana · phone"; `self` when it is the viewer. */
  author: (v: Version) => { id: string; name: string; device: string; self?: boolean }
  /** Resolves a reference id (project, section, parent, assignee) to a name. */
  refName: (field: string, id: string) => string | undefined
  labels: Map<string, Label>
  readOnly: boolean
  canLoadOlder: boolean
  onLoadOlder: () => void
  onRestoreValue: (field: string, value: unknown) => Promise<unknown>
  onRestoreVersion: (v: Version) => Promise<unknown>
  message?: string | null
  now?: number
  /** Versions shown expanded at first (stories). */
  openIds?: readonly string[]
}

function Value({ change, value, refName, labels }: { change: VersionChange; value: unknown } & Pick<HistoryViewProps, 'refName' | 'labels'>): ReactNode {
  const dt = useDateTimeFormat()
  const [showText, setShowText] = useState(false)
  const f = change.field
  if (f in EMPTY_REF) return value == null || value === '' ? EMPTY_REF[f] : typeof value === 'string' ? refName(f, value) ?? 'unknown' : String(value)
  if (f === 'due') {
    if (!value || typeof value !== 'object') return t('No date')
    const d = value as { date?: string; time?: string; tz?: string }
    if (!d.date) return t('No date')
    return [dt.formatDate(d.date, 'compact'), d.time ? dt.formatTime(d.time) : '', d.tz ? `(${zoneCity(d.tz)})` : ''].filter(Boolean).join(' ')
  }
  if (f === 'priority' && typeof value === 'number') return <Badge hue={PRIORITY_HUE[value] ?? 'slate'}>{priorityShort(value)}</Badge>
  if (f === 'labels' && Array.isArray(value)) {
    if (!value.length) return t('No labels')
    return (
      <span className="inline-flex flex-wrap gap-1">
        {value.map((id) => { const l = labels.get(String(id)); return <Badge key={String(id)} color={l?.color} tone="solid">{l?.name ?? t('Deleted label')}</Badge> })}
      </span>
    )
  }
  if (f === 'notes_doc') return t('Notes edited')
  if (f === 'description') {
    if (!value) return t('No notes')
    return (
      <span>
        {t('Notes edited')}{' '}
        <button type="button" className="text-meta text-accent underline" aria-expanded={showText} onClick={() => setShowText((v) => !v)}>{showText ? t('Hide text') : t('Show text')}</button>
        {showText && <span className="user-text mt-1 block whitespace-pre-wrap text-meta">{String(value)}</span>}
      </span>
    )
  }
  if ((f === 'completed_at' || f === 'deleted_at') && value == null) return t('No')
  if (f.endsWith('_at') && typeof value === 'number') return dt.formatInstant(value, 'datetime')
  return formatValue(f, value)
}

/** Plain text of a value, for the restore button's accessible name. */
function valueText(field: string, value: unknown, refName: HistoryViewProps['refName']): string {
  if (field in EMPTY_REF) return value == null || value === '' ? EMPTY_REF[field] : refName(field, String(value)) ?? 'unknown'
  return formatValue(field, value)
}

function VersionItem({ v, props }: { v: Version; props: HistoryViewProps }) {
  const { author, refName, labels, readOnly, onRestoreValue, onRestoreVersion, now } = props
  const [open, setOpen] = useState(() => !!props.openIds?.includes(v.id))
  const [confirming, setConfirming] = useState(false)
  const who = author(v)
  // The creating version is one line: who, from where and when, never the fields it first set (task-facts-set-only).
  if (v.created) {
    return (
      <div data-version={v.id} data-version-created className="flex items-center gap-3">
        <PersonAvatar id={who.id || 'unknown'} name={who.name || who.device} size="md" />
        <p className="min-w-0 text-body text-default">
          {who.self ? t('Created by you') : who.name ? t('Created by {name}', { name: who.name }) : t('Created')}
          {/* Where it came from (this device, the API, an AI assistant, a public link), as on every version. */}
          <span className="text-meta text-muted">{who.device ? ` · ${who.device}` : ''} · <RelativeTime ts={v.ts} now={now} /></span>
        </p>
      </div>
    )
  }
  const summary = summarizeVersion(v)
  const restorable = v.changes.filter((c) => !c.lost && canRestoreField('task', c.field))
  return (
    <div data-version={v.id}>
      <div className="flex items-start gap-3">
        <PersonAvatar id={who.id || 'unknown'} name={who.name || who.device} size="md" />
        <div className="min-w-0 flex-1">
          <button type="button" aria-expanded={open} onClick={() => setOpen((x) => !x)}
            className="inline-flex max-w-full items-start gap-1 rounded-chip text-start text-body font-medium text-default hover:underline focus-visible:outline-2 focus-visible:outline-focus">
            <Icon name="chevron-right" size="xs" className={`mt-1 shrink-0 transition-transform duration-(--duration-ui) ${open ? 'rotate-90' : ''}`} />
            <span>{summary}</span>
          </button>
          <div className="text-meta text-muted">
            {who.name ? `${who.name} · ` : ''}{who.device} · <RelativeTime ts={v.ts} now={now} />
          </div>
        </div>
      </div>
      {open && (
        <div className="ms-11 mt-2 space-y-2">
          <ul className="space-y-2" aria-label={t('Changes: {summary}', { summary })}>
            {v.changes.map((c) => (
              <li key={c.opIds.join(':')} className={`rounded-control border p-2 text-body ${c.lost ? 'border-dashed border-input bg-sunken' : 'border-default'}`} data-change={c.field}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium text-default">{changeLabel(c.field)}</span>
                  {c.lost && <Badge hue="slate" title={t('Arrived after a newer change and was never applied')}>{t('not applied')}</Badge>}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 break-words">
                  <del className="text-muted line-through decoration-1"><Value change={c} value={c.from} refName={refName} labels={labels} /></del>
                  <Icon name="arrow-right" size="xs" className="shrink-0 text-faint" />
                  <ins className="font-medium text-default no-underline"><Value change={c} value={c.to} refName={refName} labels={labels} /></ins>
                </div>
                {!readOnly && canRestoreField('task', c.field) && (
                  <Button variant="ghost" size="sm" className="mt-1" icon="rotate-ccw"
                    aria-label={t('Restore this value: {field}, {value}', { field: currentLanguage() === 'en' ? changeLabel(c.field).toLowerCase() : changeLabel(c.field), value: valueText(c.field, c.to, refName) })}
                    onClick={() => onRestoreValue(c.field, c.to)}>
                    {t('Restore this value')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {!readOnly && restorable.length > 0 && (
            <Button variant="secondary" size="sm" icon="rotate-ccw" onClick={() => setConfirming(true)}>{t('Restore this version')}</Button>
          )}
        </div>
      )}
      {confirming && (
        <ConfirmDialog tone="default" title={t('Restore this version?')} confirmLabel={t('Restore')}
          consequence={(
            <div className="space-y-2">
              <p>{t('These fields go back to this version’s values:')}</p>
              <ul className="list-disc ps-5">{restorable.map((c) => <li key={c.field}>{changeLabel(c.field)}</li>)}</ul>
              <p className="text-meta text-muted">{t('Each field is restored as its own change, recorded in the history.')}</p>
            </div>
          )}
          onConfirm={() => onRestoreVersion(v)} onCancel={() => setConfirming(false)} />
      )}
    </div>
  )
}

export function HistoryView(props: HistoryViewProps) {
  const { state, versions, canLoadOlder, onLoadOlder, message } = props
  const daily = firstDailyNoteVersion(versions, props.now ?? Date.now())
  if (state === 'offline') return <EmptyState icon="history" title={t('History needs a connection to the server')} body={t('The history is read from the server; reconnect to see it.')} />
  if (state === 'empty') return <EmptyState icon="history" title={t('No history on the server yet')} body={t('Changes appear here once this task has synced.')} />
  return (
    <div className="space-y-3 text-body">
      {state === 'error' && <ErrorText>{t('History could not be loaded.')}</ErrorText>}
      {state === 'loading' && versions.length === 0 && <Skeleton shape="line" count={4} label={t('Loading history')} />}
      {message && <p role="status" className="text-meta text-success">{message}</p>}
      {versions.length > 0 && (
        <ol className="space-y-4" aria-label={t('Versions')}>
          {versions.map((v) => (
            <li key={v.id}>
              {v === daily && <p className="mb-3 text-meta text-faint" data-testid="history-notes-daily">{t('Older note versions are kept one per day (UTC).')}</p>}
              <VersionItem v={v} props={props} />
            </li>
          ))}
        </ol>
      )}
      {canLoadOlder && <Button variant="ghost" size="sm" onClick={onLoadOlder}>{t('Older changes')}</Button>}
    </div>
  )
}

export interface HistoryTabProps {
  taskId: string
  readOnly: boolean
  /** Called with the task id after a restore (a task moved across scopes gets a new id). */
  onRestored?: (id: string) => void
}

/** Container: pages the server history and restores fields or whole versions. */
export function HistoryTab({ taskId, readOnly, onRestored }: HistoryTabProps) {
  const online = useOnline()
  // Custom field names for "Cost" instead of fields.<id> (custom-fields).
  useFieldDefs()
  const [sets, setSets] = useState<ChangeSet[]>([])
  const [before, setBefore] = useState<number | undefined>()
  const [state, setState] = useState<HistoryViewProps['state']>('idle')
  const [device, setDevice] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const me = useMe()
  const memberships = useMemberships()
  const labelRows = useAllLabels()
  const labels = useMemo(() => new Map(labelRows.map((l) => [l.id, l])), [labelRows])
  const parents = useMemo(() => parentRefs(sets), [sets])
  const refNames = useReferenceNames(parents)

  const load = useCallback(async (older?: number) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSets([])
      setState('offline')
      return
    }
    setState('loading')
    try {
      const page = await fetchHistory('task', taskId, older)
      setSets((prev) => (older ? [...prev, ...page.changeSets] : page.changeSets))
      setBefore(page.more ? page.before : undefined)
      setState('idle')
    } catch (err) {
      setSets([])
      if ((err as { status?: number }).status === 404) setState('empty')
      else if (isNetworkError(err)) setState('offline')
      else setState('error')
    }
  }, [taskId])

  useEffect(() => { void getDeviceId().then(setDevice) }, [])
  useEffect(() => {
    setSets([])
    setBefore(undefined)
    setMessage(null)
    void load()
  }, [load, online])

  const memberMap = new Map(memberships.map((m) => [m.projectId, m]))
  // A public link's tick is written as the link's creator; it reads as the link alone (public-links D6).
  const author = (v: Version) => v.device.startsWith('public:') ? { id: v.device, name: '', device: deviceLabel(v, device) } : ({
    id: v.userId,
    name: v.userId && v.userId === me ? t('You') : memberName(v.userId, memberMap) ?? t('Someone'),
    self: !!v.userId && v.userId === me,
    // The name is shown on its own; deviceLabel would add it again for someone else's change.
    device: deviceLabel(v, device),
  })

  async function afterRestore(id: string, what: string) {
    setMessage(t('Restored {what}.', { what }))
    onRestored?.(id)
    // The restore is a new op: once it reached the server it is in the history too.
    await syncNow()
    await load()
  }

  async function restoreOne(field: string, value: unknown) {
    setMessage(null)
    try {
      const id = await restoreValue('task', taskId, field, value)
      await afterRestore(id, changeLabel(field).toLowerCase())
    } catch (err) {
      setMessage(messageOf(err))
    }
  }

  // Sequential, so every op comes from this device within the same moment; a
  // restore that moves the task across scopes returns a new id the rest follows.
  async function restoreVersion(v: Version) {
    setMessage(null)
    let id = taskId
    const fields = v.changes.filter((c) => !c.lost && canRestoreField('task', c.field))
    for (const c of fields) id = await restoreValue('task', id, c.field, c.to)
    await afterRestore(id, fields.map((c) => changeLabel(c.field).toLowerCase()).join(', '))
  }

  return (
    <HistoryView state={state} versions={toVersions(sets)} author={author} refName={(f, id) => refNames.get(`${f}:${id}`)} labels={labels}
      readOnly={readOnly} canLoadOlder={before !== undefined} onLoadOlder={() => void load(before)}
      onRestoreValue={restoreOne} onRestoreVersion={restoreVersion} message={message} />
  )
}
