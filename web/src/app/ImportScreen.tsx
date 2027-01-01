import { Button, ConfirmDialog, ErrorText, PageBody, PageHeader } from '../ui'
import { Skeleton } from '../ui'
import { requestTemplateDialog } from './TemplateDialogHost'
import { ProjectPickerField } from './ProjectPickerField'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, FileReadError, isNetworkError } from '../lib/api'
import { errorText } from '../lib/errorText'
import { useAction } from '../lib/useAction'
import { useProjectsOfEveryWorkspace, useUserPrefsRow, useWorkspaceState } from '../lib/localData'
import { readDefaultReminders } from '../lib/defaultReminder'
import { visibleProjects } from '../lib/projects'
import { projectsIn } from '../lib/workspaces'
import { applyImportViewHints } from '../lib/sections'
import { useOnline } from '../lib/online'
import { syncNow, useSyncStatus } from '../lib/sync'
import {
  IMPORT_FORMATS, NOTION_ROLES, type ImportFormat, type ImportJob, type ImportOptions, type ImportPreview, type ImportRow, type NotionRole, type Project, type Workspace,
} from '../lib/types'
import { navigate } from './router'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { t, msg, translatedMap } from '../lib/i18n'
import { readJSON, writeJSON } from '../lib/deviceStorage'
import { isEnabled, useEncryption } from '../lib/e2ee'
import { SWITCH_APPS, type SwitchApp } from '../lib/switchApps'
import { SwitchFromPicker } from './import/SwitchFromPicker'
import { attachJob, discardPending, pendingJobs, prepareImport, saveDraft, writeImportContent, type ContentResult, type PreparedImport } from '../lib/importContent'

/** Last fetched job list, kept per device so past summaries stay readable offline. */
const JOBS_CACHE_KEY = 'opentodo.importJobs'
const POLL_MS = 800
/** The content phase looks again for rows that have not arrived yet after this, doubling up to the cap. */
const CONTENT_RETRY_MS = 1500
const CONTENT_RETRY_MAX_MS = 30_000

/** The wait before the content phase's next attempt (0-based), backing off to CONTENT_RETRY_MAX_MS. */
export function contentRetryDelay(attempt: number): number {
  return Math.min(CONTENT_RETRY_MS * 2 ** Math.max(0, attempt), CONTENT_RETRY_MAX_MS)
}
/** Rows rendered in the preview table; the totals always count every row. */
const TABLE_LIMIT = 500

const FORMAT_LABELS = translatedMap<ImportFormat>({
  opentodo: msg('OpenTodo export (JSON)'),
  'todoist-backup': msg('Todoist backup (ZIP)'),
  'todoist-csv': msg('Todoist project (CSV)'),
  'things-db': msg('Things 3 database'),
  'ticktick-csv': msg('TickTick backup (CSV)'),
  'ticktick-habits': msg('TickTick habits (.xlsx)'),
  'loop-habits': msg('Loop Habit Tracker (CSV export ZIP)'),
  'linear-csv': msg('Linear export (CSV)'),
  'google-tasks-json': msg('Google Tasks (Takeout JSON)'),
  'trello-json': msg('Trello board (JSON)'),
  'asana-csv': msg('Asana project (CSV)'),
  'microsoft-todo-json': msg('Microsoft To Do (JSON from the PowerShell script)'),
  'apple-reminders-json': msg('Apple Reminders (JSON from the Shortcut)'),
  'anydo-json': msg('Any.do (JSON from a data request)'),
  'vikunja-export': msg('Vikunja (export ZIP)'),
  'tududi-db': msg('Tududi (database)'),
  'super-productivity-json': msg('Super Productivity (backup JSON)'),
  'omnifocus-backup': msg('OmniFocus (backup)'),
  'omnifocus-csv': msg('OmniFocus (CSV)'),
  'notion-csv': msg('Notion (Markdown and CSV export)'),
  ics: msg('iCalendar tasks (.ics)'),
  'markdown-notes': msg('Markdown notes (Obsidian, Bear, a folder of .md files)'),
  enex: msg('Evernote notes (.enex)'),
  'json-items': msg('JSON: projects / sections / items'),
  'json-lists': msg('JSON: lists of tasks'),
  'json-generic': msg('JSON: task list'),
  csv: 'CSV',
})

/** The role names of a Notion database's columns (migration-everywhere D3). */
const ROLE_LABELS = translatedMap<NotionRole>({
  status: msg('Done or status'),
  due: msg('Due date'),
  labels: msg('Labels'),
  priority: msg('Priority'),
  project: msg('Project'),
  notes: msg('Notes'),
})

const OUTCOME_STYLE: Record<ImportRow['outcome'], string> = {
  create: 'text-success',
  update: 'text-info',
  skip: 'text-muted',
  error: 'text-danger',
}

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

function timeZones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
  try {
    return intl.supportedValuesOf?.('timeZone') ?? []
  } catch {
    return []
  }
}

function readCachedJobs(): ImportJob[] | null {
  return readJSON<ImportJob[] | null>(JOBS_CACHE_KEY, null)
}

function cacheJobs(jobs: ImportJob[]) {
  writeJSON(JOBS_CACHE_KEY, jobs) // storage may be unavailable (private mode); the list is only a convenience
}

export const DEFAULT_OPTIONS: Required<Omit<ImportOptions, 'format' | 'targetProject' | 'workspace' | 'columns' | 'content' | 'clientToken'>> = {
  timeZone: 'UTC', sections: 'section', duplicates: 'skip', errors: 'skip_rows', existing: 'skip',
}

/**
 * Importing with a Todoist API token instead of a backup, which needs Premium
 * (todoist-api-import): the token is sent once for the fetch and never kept.
 */
function TodoistToken({ disabled, onFetch }: { disabled: boolean; onFetch: (token: string) => void }) {
  const [token, setToken] = useState('')
  return (
    <form className="space-y-2 rounded-control border border-default p-3" data-todoist-token
      onSubmit={(e) => { e.preventDefault(); if (token.trim()) onFetch(token.trim()) }}>
      <label className="block text-body font-medium" htmlFor="todoist-token">{t('Or import with a Todoist API token')}</label>
      <p className="text-meta text-muted">{t('No backup needed: in Todoist, open Settings → Integrations → Developer and copy the API token. It is used once to read your projects, tasks and comments, and never stored.')}</p>
      <div className="flex gap-2">
        <input id="todoist-token" type="password" autoComplete="off" className="ui-input min-w-0 flex-1" value={token} disabled={disabled} onChange={(e) => setToken(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={disabled || !token.trim()} data-todoist-fetch>{t('Fetch from Todoist')}</Button>
      </div>
    </form>
  )
}

export interface ImportViewProps {
  offline: boolean
  /** Fetches the account from Todoist with an API token and previews it like a file (todoist-api-import). */
  onTodoistToken?: (token: string) => void
  fileName: string | null
  format: ImportFormat | ''
  options: typeof DEFAULT_OPTIONS & { targetProject: string }
  projects: Project[]
  /**
   * The account's workspaces (OpenSpec change import-workspace); the choice is
   * shown only with more than one. `workspace` is the chosen id, '' for "As in
   * the export" (own exports only).
   */
  workspaces: Workspace[]
  workspace: string
  onWorkspace: (id: string) => void
  zones: string[]
  preview: ImportPreview | null
  busy: boolean
  error: string | null
  job: ImportJob | null
  jobs: ImportJob[] | null
  onPickFile: (file: File | null) => void
  onFormat: (format: ImportFormat | '') => void
  onOption: <K extends keyof ImportViewProps['options']>(key: K, value: ImportViewProps['options'][K]) => void
  onPreview: () => void
  /** The app chosen under "Switching from…" (its guide id), or null (migration-everywhere D5). */
  switchFrom: string | null
  onSwitchFrom: (app: SwitchApp | null) => void
  /** The account encrypts its content (the picker says what an import means then). */
  encrypted: boolean
  /** A Notion export's column for a role changed: null for "not imported" (re-runs the preview). */
  onColumn: (role: NotionRole, column: string | null) => void
  onStart: () => void
  onUndo: (job: ImportJob) => void
  /** Gives a past import's tasks the default reminder (import-default-reminders D3); absent while no default is set. */
  onAddReminders?: (job: ImportJob) => void
  /** How many tasks of which import just got a reminder. */
  remindersAdded?: { jobId: string; tasks: number } | null
  /** The content this device writes for an encrypted account's import (encrypted-reimport D7), or null. */
  content?: ContentResult | null
}

/** The one status line of the content phase. */
export function contentLine(c: ContentResult): string {
  if (c.state === 'running' || c.state === 'waiting') return t('Writing the text of your import on this device…')
  if (c.state !== 'done') return ''
  const missed = c.notImported + c.failed
  return missed > 0
    ? t('{n, plural, one {Text written on this device. # value was not written.} other {Text written on this device. # values were not written.}}', { n: missed })
    : t('Text written on this device.')
}

function Totals({ t: item }: { t: ImportPreview['totals'] }) {
  const parts = [
    t('{n} to create', { n: item.create }), item.update ? t('{n} to update', { n: item.update }) : '', t('{n} skipped', { n: item.skip }), t('{n} with errors', { n: item.error }),
    item.possibleDuplicates ? t('{n, plural, one {# possible duplicate} other {# possible duplicates}}', { n: item.possibleDuplicates }) : '',
    item.newProjects ? t('{n, plural, one {# new project} other {# new projects}}', { n: item.newProjects }) : '', item.newLabels ? t('{n, plural, one {# new label} other {# new labels}}', { n: item.newLabels }) : '',
    item.newSections ? t('{n, plural, one {# new section} other {# new sections}}', { n: item.newSections }) : '', item.recurring ? t('{n} recurring', { n: item.recurring }) : '',
    item.reminders ? t('{n, plural, one {# reminder} other {# reminders}}', { n: item.reminders }) : '', item.deadlines ? t('{n} with deadlines', { n: item.deadlines }) : '',
    item.fields ? t('{n, plural, one {# new field} other {# new fields}}', { n: item.fields }) : '',
    item.notes ? t('{n, plural, one {# note} other {# notes}}', { n: item.notes }) : '',
  ].filter(Boolean)
  return <p className="text-body text-muted">{t('{n, plural, one {# row} other {# rows}}: {summary}', { n: item.rows, summary: parts.join(' · ') })}</p>
}

/** The preview's line naming the target workspace ("3 new projects into Work"). */
export function workspaceLine(preview: ImportPreview, workspaces: readonly Workspace[], id: string): string {
  const w = workspaces.length > 1 ? workspaces.find((x) => x.id === id) : undefined
  if (!w) return ''
  const n = preview.totals.newProjects
  return n > 0
    ? t('{n, plural, one {# new project} other {# new projects}} into {workspace}', { n, workspace: w.name })
    : t('Everything goes into {workspace}', { workspace: w.name })
}

function jobSummary(j: ImportJob): string {
  const item = j.totals
  const base = j.status === 'running'
    ? `writing ${item.written}/${item.entities}`
    : `${item.create} created${item.update ? `, ${item.update} updated` : ''}, ${item.skip} skipped, ${item.error} errors`
  return `${FORMAT_LABELS[j.format] ?? j.format} · ${base}`
}

/** Pure view: every state of the Import screen renders from props (tested without a DOM). */
export function ImportView(p: ImportViewProps) {
  const dt = useDateTimeFormat()
  const { options: o } = p
  const disabled = p.offline || p.busy
  const isOwn = (p.format || p.preview?.format) === 'opentodo'
  const actionable = p.preview ? p.preview.totals.create + p.preview.totals.update : 0
  const into = p.preview ? workspaceLine(p.preview, p.workspaces, p.workspace) : ''
  return (
    <PageBody width="list" className="space-y-6">
      <PageHeader title={t('Import data')} help="import" back={{ label: t('Data'), href: '/settings/data', onClick: () => navigate({ view: 'settings', section: 'data' }) }} />
      <section>
        <p className="text-body text-muted">
          {t('Bring in tasks from an OpenTodo export, a CSV file or another task manager\'s JSON export. You see a preview first; nothing is written until you confirm, and every import can be undone. Import runs on your server, so it needs a connection. Help explains the formats and options.')}
        </p>
      </section>

      {p.offline && (
        <p role="status" className="rounded-control border border-warning bg-warning-soft p-3 text-body text-on-warning-soft">
          {t('You are offline. Import needs a connection to your server; the file picker is disabled until you are back online.')}
        </p>
      )}

      <SwitchFromPicker value={p.switchFrom} onChange={p.onSwitchFrom} disabled={disabled} encrypted={p.encrypted} />
      {p.switchFrom === 'todoist' && p.onTodoistToken && <TodoistToken disabled={disabled} onFetch={p.onTodoistToken} />}

      <section className="space-y-3">
        <label className="block text-body font-medium" htmlFor="import-file">{t('File')}</label>
        <input id="import-file" type="file" accept=".json,.csv,.txt,.zip,.xml,.xlsx,.sqlite,.sqlite3,.ics,.md,.markdown,.enex,application/json,text/csv,text/calendar,application/zip,application/x-zip-compressed,application/vnd.sqlite3,application/x-sqlite3,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={disabled}
          className="block w-full text-body file:me-3 file:rounded-control file:border-0 file:bg-sunken file:px-3 file:py-1.5 file:text-body"
          onChange={(e) => p.onPickFile(e.target.files?.[0] ?? null)} />

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-body">
            <span className="mb-1 block text-muted">{t('Format')}</span>
            <select className="ui-input" value={p.format} disabled={disabled} onChange={(e) => p.onFormat(e.target.value as ImportFormat | '')}>
              <option value="">{t('Detect automatically')}{p.preview && !p.format ? ` (${FORMAT_LABELS[p.preview.format]})` : ''}</option>
              {IMPORT_FORMATS.map((f) => <option key={f} value={f}>{FORMAT_LABELS[f]}</option>)}
            </select>
          </label>
          {p.workspaces.length > 1 && (
            <label className="text-body">
              <span className="mb-1 block text-muted">{t('Workspace')}</span>
              <select className="ui-input" value={p.workspace} disabled={disabled} onChange={(e) => p.onWorkspace(e.target.value)} data-import-workspace>
                {(isOwn || p.workspace === '') && <option value="">{t('As in the export')}</option>}
                {p.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </label>
          )}
          <div className="text-body">
            <span className="mb-1 block text-muted" aria-hidden>{t('Tasks without a project go to')}</span>
            <ProjectPickerField label={t('Tasks without a project go to')} projects={p.projects} value={p.projects.some((x) => x.id === o.targetProject) ? o.targetProject : null} disabled={disabled}
              onChange={(id) => p.onOption('targetProject', id ?? '')} rankContext="import.target" />
          </div>
          <label className="text-body">
            <span className="mb-1 block text-muted">{t('Time zone for date-times with a zone')}</span>
            <input className="ui-input" list="import-zones" value={o.timeZone} disabled={disabled} onChange={(e) => p.onOption('timeZone', e.target.value)} />
            <datalist id="import-zones">{p.zones.map((z) => <option key={z} value={z} />)}</datalist>
          </label>
          <label className="text-body">
            <span className="mb-1 block text-muted">{t('Sections')}</span>
            <select className="ui-input" value={o.sections} disabled={disabled} onChange={(e) => p.onOption('sections', e.target.value as 'section' | 'label' | 'ignore')}>
              <option value="section">{t('Keep as sections')}</option>
              <option value="label">{t('Turn into labels')}</option>
              <option value="ignore">{t('Ignore')}</option>
            </select>
          </label>
          <label className="text-body">
            <span className="mb-1 block text-muted">{t('Possible duplicates')}</span>
            <select className="ui-input" value={o.duplicates} disabled={disabled} onChange={(e) => p.onOption('duplicates', e.target.value as 'skip' | 'import')}>
              <option value="skip">{t('Skip them')}</option>
              <option value="import">{t('Import them anyway')}</option>
            </select>
          </label>
          <label className="text-body">
            <span className="mb-1 block text-muted">{t('Rows with errors')}</span>
            <select className="ui-input" value={o.errors} disabled={disabled} onChange={(e) => p.onOption('errors', e.target.value as 'skip_rows' | 'abort')}>
              <option value="skip_rows">{t('Skip those rows')}</option>
              <option value="abort">{t('Abort the whole import')}</option>
            </select>
          </label>
          {isOwn && (
            <label className="text-body">
              <span className="mb-1 block text-muted">{t('Items that already exist')}</span>
              <select className="ui-input" value={o.existing} disabled={disabled} onChange={(e) => p.onOption('existing', e.target.value as 'skip' | 'overwrite')}>
                <option value="skip">{t('Keep mine (skip)')}</option>
                <option value="overwrite">{t('Overwrite changed fields')}</option>
              </select>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={disabled || !p.fileName} onClick={p.onPreview}>
            {p.preview ? t('Refresh preview') : t('Preview')}
          </Button>
          <Button variant="primary" disabled={disabled || !p.preview || actionable === 0 || p.job?.status === 'running'} onClick={p.onStart}>
            {t('Import {actionable, plural, one {# item} other {# items}}', { actionable })}
          </Button>
          {p.busy && <span className="text-meta text-faint">{t('Working…')}</span>}
        </div>
        {p.error && <ErrorText size="body">{p.error}</ErrorText>}
      </section>

      {p.job && (
        <section aria-live="polite" className="rounded-control border border-default p-3 text-body">
          <p className="font-medium">
            {p.job.status === 'running' ? t('Importing…') : p.job.status === 'done' ? t('Import finished') : p.job.status === 'failed' ? t('Import failed') : t('Import undone')}
          </p>
          <p className="text-muted">{jobSummary(p.job)}</p>
          {p.job.status === 'running' && p.job.totals.entities > 0 && (
            <progress className="mt-2 w-full" max={p.job.totals.entities} value={p.job.totals.written} />
          )}
          {p.job.message && <p className="mt-1 text-danger">{p.job.message}</p>}
          {p.content && contentLine(p.content) && <p className="mt-1 text-muted" data-import-content>{contentLine(p.content)}</p>}
        </section>
      )}
      {!p.job && p.content && contentLine(p.content) && (
        <p role="status" className="text-body text-muted" data-import-content>{contentLine(p.content)}</p>
      )}

      {p.preview && (
        <section className="space-y-2">
          <h2 className="font-semibold">
            {t('Preview · {format}', { format: FORMAT_LABELS[p.preview.format] })}{p.preview.version ? ` v${p.preview.version}` : ''}
          </h2>
          {p.preview.detected && p.preview.detected !== p.preview.format && (
            <p role="status" className="text-body text-warning" data-import-detected>
              {t('This file looks like {format}, not the format you chose.', { format: FORMAT_LABELS[p.preview.detected] ?? p.preview.detected })}{' '}
              <button type="button" className="text-accent underline" disabled={disabled} onClick={() => p.onFormat(p.preview!.detected!)}>
                {t('Read it as {format}', { format: FORMAT_LABELS[p.preview.detected] ?? p.preview.detected })}
              </button>
            </p>
          )}
          <Totals t={p.preview.totals} />
          {into && <p className="text-body" data-import-into>{into}</p>}
          {p.preview.template && (
            <p className="text-body text-muted" data-template-hint>
              {t('This file is a template. Importing it creates it once, with the ids and dates in the file. To start a fresh copy with dates moved to a start day, use')}{' '}
              <button type="button" className="text-accent underline" onClick={requestTemplateDialog}>{t('From a template…')}</button>
            </p>
          )}
          {p.preview.notes?.filter((n) => !(p.preview?.template && n.startsWith('This file is a template'))).map((n) => <p key={n} className="text-body text-warning">{n}</p>)}
          {p.preview.columns?.roles && (
            <fieldset className="grid gap-3 sm:grid-cols-2" data-notion-columns>
              <legend className="mb-1 text-body text-muted">{t('Which column holds what')}</legend>
              {NOTION_ROLES.map((role) => (
                <label key={role} className="text-body">
                  <span className="mb-1 block text-muted">{ROLE_LABELS[role]}</span>
                  <select className="ui-input" value={p.preview?.columns?.roles?.[role] ?? ''} disabled={disabled}
                    onChange={(e) => p.onColumn(role, e.target.value === '' ? null : e.target.value)}>
                    <option value="">{t('Not imported')}</option>
                    {(p.preview?.columns?.available ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              ))}
            </fieldset>
          )}
          {p.preview.columns && !p.preview.columns.roles && (
            <p className="text-meta text-muted">
              {t('Columns used:')}{' '}{p.preview.columns.recognised.join(', ') || t('none')}
              {p.preview.columns.ignored.length > 0 && <>{' '}{t('· ignored: {columns}', { columns: p.preview.columns.ignored.join(', ') })}</>}
            </p>
          )}
          <div className="max-h-[50dvh] overflow-auto rounded-control border border-default" data-scroll-x>
            <table className="w-full text-start text-body">
              <thead className="sticky top-0 bg-canvas text-meta text-muted">
                <tr><th className="px-2 py-1 text-start">{t('Row')}</th><th className="px-2 py-1 text-start">{t('Title')}</th><th className="px-2 py-1 text-start">{t('Project')}</th><th className="px-2 py-1 text-start">{t('Outcome')}</th><th className="px-2 py-1 text-start">{t('Details')}</th></tr>
              </thead>
              <tbody>
                {p.preview.rows.slice(0, TABLE_LIMIT).map((r, i) => (
                  <tr key={`${r.sourceId ?? ''}-${i}`} className="border-t border-default align-top">
                    <td className="px-2 py-1 text-meta text-faint">{r.file ? `${r.file}:${r.row ?? ''}` : r.row ?? r.sourceId}</td>
                    <td className="px-2 py-1">{r.kind !== 'task' && <span className="me-1 text-meta text-faint">{r.kind}</span>}{r.title || <em className="text-faint">{t('untitled')}</em>}</td>
                    <td className="px-2 py-1 text-muted">{r.project}</td>
                    <td className={`px-2 py-1 font-medium ${OUTCOME_STYLE[r.outcome]}`}>{r.outcome}</td>
                    <td className="px-2 py-1 text-meta text-muted">
                      {r.reason && <div className={r.outcome === 'error' ? 'text-danger' : ''}>{r.reason.replace(/_/g, ' ')}</div>}
                      {r.warnings?.map((w) => <div key={w} className="text-warning">{w}</div>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(p.preview.truncated || p.preview.rows.length > TABLE_LIMIT) && (
            <p className="text-meta text-faint">{t('Showing the first rows; rows with errors, skips and warnings are listed first. The totals count every row.')}</p>
          )}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">{t('Past imports')}</h2>
        {p.jobs === null && (p.offline ? <p className="text-body text-faint">{t('No imports loaded yet.')}</p> : <Skeleton shape="line" count={3} label={t('Loading past imports')} />)}
        {p.jobs && p.jobs.length === 0 && <p className="text-body text-faint">{t('No imports yet.')}</p>}
        <ul className="divide-y divide-(--ot-border)">
          {p.jobs?.map((j) => (
            <li key={j.id} className="flex items-center gap-3 py-2 text-body">
              <div className="min-w-0 flex-1">
                <p>
                  <span className="me-2 rounded-control bg-sunken dark:bg-raised px-1.5 py-0.5 text-meta">{j.status}</span>
                  {dt.formatInstant(j.createdAt, 'datetime')}
                </p>
                <p className="truncate text-meta text-muted">{jobSummary(j)}{j.message ? ` · ${j.message}` : ''}</p>
                {p.remindersAdded?.jobId === j.id && (
                  <p role="status" className="text-meta text-muted">{t('{n, plural, =0 {Every task already has its reminders.} one {# task got your default reminder.} other {# tasks got your default reminder.}}', { n: p.remindersAdded.tasks })}</p>
                )}
              </div>
              {(j.status === 'done' || j.status === 'failed') && j.totals.create > 0 && p.onAddReminders && (
                <Button variant="secondary" size="sm" className="text-meta" disabled={disabled} onClick={() => p.onAddReminders?.(j)}>{t('Add reminders')}</Button>
              )}
              {(j.status === 'done' || j.status === 'failed') && (
                <Button variant="danger" size="sm" className="text-meta" disabled={disabled} onClick={() => p.onUndo(j)}>{t('Undo')}</Button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </PageBody>
  )
}

/** The format of the app chosen under "Switching from…". */
function switchFormat(guide: string | null): ImportFormat | '' {
  return SWITCH_APPS.find((a) => a.guide === guide)?.format ?? ''
}

function describe(err: unknown): string {
  if (err instanceof FileReadError) return t('That file could not be read. Choose it again, or copy it to this device first.')
  return errorText(err, { capitalise: false, offline: t('The server could not be reached. Import needs a connection.') })
}

/**
 * The content phase of an encrypted account's import (encrypted-reimport D4,
 * D5): writes each job's waiting text on this device, again with back-off until
 * its rows have arrived, and resumes what an earlier visit left.
 */
function useImportContent(offline: boolean, setError: (e: string | null) => void) {
  const [content, setContent] = useState<ContentResult | null>(null)
  // One retry timer and attempt count per job.
  const contentTimers = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; attempt: number }>())
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    const timers = contentTimers.current
    return () => {
      mounted.current = false
      for (const { timer } of timers.values()) clearTimeout(timer)
      timers.clear()
    }
  }, [])

  /** Writes a job's content on this device, again until its rows have arrived (encrypted-reimport D4, D5). */
  const runContent = useCallback(async (id: string) => {
    if (!mounted.current) return
    const retry = () => {
      const t = contentTimers.current.get(id)
      if (t) clearTimeout(t.timer)
      const attempt = t ? t.attempt + 1 : 0
      contentTimers.current.set(id, { attempt, timer: setTimeout(() => void runContent(id), contentRetryDelay(attempt)) })
    }
    try {
      // Only a job whose text waits on this device (a plain account's never does).
      if (!(await pendingJobs()).some((p) => p.jobId === id)) return
      await syncNow()
      const res = await writeImportContent(id)
      if (!mounted.current || res.state === 'none') return
      setContent(res)
      if (res.state === 'waiting' || res.state === 'running') retry()
      else {
        contentTimers.current.delete(id)
        void syncNow()
      }
    } catch (err) {
      if (!mounted.current) return
      if (isNetworkError(err)) retry()
      else setError(describe(err))
    }
  }, [setError])

  // Content left from an earlier visit (a reload, the screen left meanwhile) is written now.
  useEffect(() => {
    if (offline) return
    void pendingJobs().then((list) => list.forEach((p) => { if (p.jobId) void runContent(p.jobId) }))
  }, [offline, runContent])
  return { content, setContent, runContent }
}

/** Settings → Import: owns the state, talks to the server and polls the running job. */
export function ImportScreen() {
  const online = useOnline()
  const sync = useSyncStatus()
  const offline = !online || sync.state === 'offline'
  const every = useProjectsOfEveryWorkspace()
  const wsState = useWorkspaceState()
  const [file, setFile] = useState<File | null>(null)
  const [format, setFormat] = useState<ImportFormat | ''>('')
  const [switchFrom, setSwitchFrom] = useState<string | null>(null)
  const { enabled: encrypted } = useEncryption()
  // null until the user picks: the current workspace, or "As in the export" for an own export.
  const [workspaceChoice, setWorkspaceChoice] = useState<string | null>(null)
  const [detected, setDetected] = useState<ImportFormat | null>(null)
  const isOwn = (format || detected) === 'opentodo'
  const workspace = workspaceChoice ?? (isOwn ? '' : wsState.current)
  const projects = useMemo(() => {
    const here = projectsIn({ ...wsState, current: workspace || wsState.current }, every)
    return visibleProjects(here).sort((a, b) => a.name.localeCompare(b.name))
  }, [every, wsState, workspace])
  const [options, setOptions] = useState<ImportViewProps['options']>({ ...DEFAULT_OPTIONS, timeZone: browserTimeZone(), targetProject: '' })
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  // A Notion export's column choices; reset with the file.
  const [columns, setColumns] = useState<NonNullable<ImportOptions['columns']>>({})
  const { busy, error, setError, run } = useAction({ describe })
  const [job, setJob] = useState<ImportJob | null>(null)
  const [jobs, setJobs] = useState<ImportJob[] | null>(() => readCachedJobs())
  const [zones] = useState(timeZones)
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // The upload made for the chosen file (structure only on an encrypted account), and the content phase.
  const prepared = useRef<{ file: File; options: string; value: PreparedImport } | null>(null)

  const loadJobs = useCallback(async () => {
    try {
      const res = await api.listImportJobs()
      setJobs(res.jobs)
      cacheJobs(res.jobs)
    } catch (err) {
      if (!isNetworkError(err)) setError(describe(err))
    }
  }, [setError])

  useEffect(() => {
    if (!offline) void loadJobs()
  }, [offline, loadJobs])
  useEffect(() => () => { if (pollRef.current) clearTimeout(pollRef.current) }, [])
  const { content, setContent, runContent } = useImportContent(offline, setError)


  /** The upload for a file and options: on an encrypted account an own JSON export goes without its content. */
  async function upload(f: File, opts: ImportOptions): Promise<PreparedImport> {
    // Read from the device at upload time: the live state can still be loading.
    const enc = encrypted || (await isEnabled())
    const key = JSON.stringify([opts, enc])
    if (prepared.current?.file === f && prepared.current.options === key) return prepared.current.value
    const value = await prepareImport(f, opts, enc)
    prepared.current = { file: f, options: key, value }
    return value
  }

  /** The preview with the titles from this device's copy of the file (the server's rows carry none). */
  function withTitles(res: ImportPreview, prep: PreparedImport): ImportPreview {
    const titles = prep.split?.titles
    if (!titles) return res
    return { ...res, rows: res.rows.map((r) => (r.title || !r.sourceId || !titles[r.sourceId] ? r : { ...r, title: titles[r.sourceId] })) }
  }

  function requestOptions(ws: string = workspace, cols: NonNullable<ImportOptions['columns']> = columns, fmt: ImportFormat | '' = format): ImportOptions {
    const out: ImportOptions = {
      timeZone: options.timeZone, sections: options.sections, duplicates: options.duplicates, errors: options.errors, existing: options.existing,
    }
    if (fmt) out.format = fmt
    if (options.targetProject && projects.some((p) => p.id === options.targetProject)) out.targetProject = options.targetProject
    if (ws && wsState.list.length > 1) out.workspace = ws
    if (Object.keys(cols).length > 0) out.columns = cols
    return out
  }

  // The preview itself, for runPreview and for an action that already runs (the Todoist fetch).
  async function previewOf(f: File, cols: NonNullable<ImportOptions['columns']>, fmt: ImportFormat | '') {
    // A new file's format is not known yet: the user's choice, else the
    // current workspace unless the format was set to an own export.
    const ws = workspaceChoice ?? (fmt === 'opentodo' ? '' : wsState.current)
    try {
      let prep = await upload(f, requestOptions(ws, cols, fmt))
      let res = await api.previewImport(prep.file, f.name, prep.options)
      if (res.format === 'opentodo' && workspaceChoice === null && ws) {
        // An own export detected on the way: its default is "As in the export".
        prep = await upload(f, requestOptions('', cols, fmt))
        res = await api.previewImport(prep.file, f.name, prep.options)
      }
      setDetected(res.format)
      setPreview(withTitles(res, prep))
    } catch (err) {
      setPreview(null)
      throw err
    }
  }
  async function runPreview(f: File | null = file, cols: NonNullable<ImportOptions['columns']> = columns, fmt: ImportFormat | '' = format) {
    if (f) await run(() => previewOf(f, cols, fmt))
  }

  function poll(id: string) {
    pollRef.current = setTimeout(async () => {
      try {
        const { job: j } = await api.getImportJob(id)
        setJob(j)
        if (j.status === 'running') {
          poll(id)
          return
        }
        // Devices are woken over the event stream; pull right away on this one too.
        void syncNow()
        void runContent(id)
        await loadJobs()
        setPreview(null)
      } catch (err) {
        if (isNetworkError(err)) poll(id)
        else setError(describe(err))
      }
    }, POLL_MS)
  }

  async function start() {
    if (!file) return
    await run(async () => {
      const prep = await upload(file, requestOptions())
      // Kept on this device before the request: a reload while it runs loses nothing.
      // Saved before the request, under a fresh token per attempt (D5).
      const options = prep.split ? await saveDraft(prep.split, prep.options) : prep.options
      let j: ImportJob
      try {
        j = (await api.startImport(prep.file, file.name, options)).job
      } catch (err) {
        // Refused: no job carries this attempt's token. Lost on the way: one may, and pendingJobs finds it.
        if (options.clientToken && !isNetworkError(err)) await discardPending(options.clientToken)
        throw err
      }
      if (options.clientToken) await attachJob(options.clientToken, j.id)
      setContent(null)
      await applyImportViewHints(j.viewHints)
      setJob(j)
      poll(j.id)
      void loadJobs()
    })
  }

  const [undoing, setUndoing] = useState<ImportJob | null>(null)
  async function undo(j: ImportJob) {
    await run(async () => {
      const res = await api.undoImport(j.id)
      if (job?.id === j.id) setJob(res.job)
      void syncNow()
      // Its text is not written any more (writeImportContent also discards it for an undone job).
      void discardPending(j.id)
      await loadJobs()
    })
  }

  const defaults = readDefaultReminders(useUserPrefsRow())
  const [reminding, setReminding] = useState<ImportJob | null>(null)
  const [remindersAdded, setRemindersAdded] = useState<{ jobId: string; tasks: number } | null>(null)
  async function addReminders(j: ImportJob) {
    await run(async () => {
      const res = await api.addImportReminders(j.id)
      setRemindersAdded({ jobId: j.id, tasks: res.tasks })
      void syncNow()
    })
  }

  const created = undoing ? undoing.totals.create + undoing.totals.newProjects + undoing.totals.newLabels : 0
  return (
    <>
    <ImportView
      offline={offline}
      fileName={file?.name ?? null}
      format={format}
      options={options}
      projects={projects}
      workspaces={wsState.list}
      workspace={workspace}
      onWorkspace={(id) => { setWorkspaceChoice(id); setPreview(null) }}
      zones={zones}
      preview={preview}
      busy={busy}
      error={error}
      job={job}
      jobs={jobs}
      onTodoistToken={(token) => void run(async () => {
        const data = await api.fetchTodoist(token)
        const f = new File([JSON.stringify(data)], 'todoist.json', { type: 'application/json' })
        setFile(f)
        setFormat('json-items')
        setColumns({})
        setDetected(null)
        setPreview(null)
        setJob(null)
        await previewOf(f, {}, 'json-items')
      })}
      onPickFile={(f) => {
        setFile(f)
        setColumns({})
        setDetected(null)
        setPreview(null)
        setJob(null)
        if (f) void runPreview(f, {})
      }}
      switchFrom={switchFrom}
      encrypted={encrypted}
      onSwitchFrom={(app) => {
        setSwitchFrom(app?.guide ?? null)
        setFormat(app?.format ?? '')
        setPreview(null)
        if (file) void runPreview(file, columns, app?.format ?? '')
      }}
      onFormat={(f) => {
        setFormat(f)
        setPreview(null)
        if (f !== switchFormat(switchFrom)) setSwitchFrom(null)
        if (file && f) void runPreview(file, columns, f)
      }}
      onOption={(key, value) => { setOptions((cur) => ({ ...cur, [key]: value })); setPreview(null) }}
      onPreview={() => void runPreview()}
      onColumn={(role, column) => {
        const next = { ...columns, [role]: column }
        setColumns(next)
        void runPreview(file, next)
      }}
      onStart={() => void start()}
      onUndo={setUndoing}
      onAddReminders={defaults.timed !== null || defaults.dated !== null ? setReminding : undefined}
      remindersAdded={remindersAdded}
      content={content}
    />
    {undoing && (
      <ConfirmDialog title={t('Undo this import?')} confirmLabel={t('Undo import')}
        consequence={t('{n, plural, one {The # item it created will be deleted on every device. Items it updated are kept.} other {The # items it created will be deleted on every device. Items it updated are kept.}}', { n: created })}
        onConfirm={() => undo(undoing)} onCancel={() => setUndoing(null)} />
    )}
    {reminding && (
      <ConfirmDialog tone="default" title={t('Add your default reminder to this import?')} confirmLabel={t('Add reminders')}
        consequence={t('Its open tasks with a date and no reminder get one. Reminders whose time has passed send no notification.')}
        onConfirm={() => addReminders(reminding)} onCancel={() => setReminding(null)} />
    )}
    </>
  )
}
