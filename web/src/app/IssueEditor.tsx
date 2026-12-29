// The issue connection editor (OpenSpec change issue-import, design D13; issue-connections
// "Connection editor"): provider, host, the token as a password field that is never
// prefilled ("Replace token" when editing), the filter, the target project through the
// project picker, label mapping and the interval. The server's validation error is shown
// beside the field it names.
import type { ReactNode } from 'react'
import { Button, Dialog, Field, Input, Notice, Select, Switch } from '../ui'
import type { IssueConnection, IssueConnectionInput, IssueProvider, Project } from '../lib/types'
import { t } from '../lib/i18n'
import { ProjectPickerField } from './ProjectPickerField'
import { PROVIDERS, allScopeLabel, placesFieldLabel, placesScopeLabel, providerInfo } from './issueProviders'

export interface IssueDraft {
  id?: string
  provider: IssueProvider
  host: string
  /** Typed in this dialog only; never filled from the server. */
  token: string
  name: string
  projectId: string | null
  scope: IssueConnection['filter']['scope']
  repositories: string
  labels: string
  mapLabels: boolean
  interval: number
}

/** The field an error belongs to, and its message. */
export interface FieldErrorState {
  field: string
  message: string
}

export const INTERVALS = [15, 30, 60, 360, 1440] as const
const MAX_REPOSITORIES = 20
const MAX_LABELS = 10
/** Providers whose repositories can be listed whoever an issue is assigned to (issues.AllIssues). */
const ALL_ISSUES: ReadonlySet<IssueProvider> = new Set<IssueProvider>(['github', 'gitlab', 'gitea', 'redmine'])

export function newDraft(): IssueDraft {
  return { provider: 'github', host: providerInfo('github').host, token: '', name: '', projectId: null, scope: 'assigned', repositories: '', labels: '', mapLabels: false, interval: 30 }
}

export function draftOf(c: IssueConnection): IssueDraft {
  return {
    id: c.id, provider: c.provider, host: c.host, token: '', name: c.name, projectId: c.project_id, scope: c.filter.scope,
    repositories: c.filter.repositories.join(', '), labels: c.filter.labels.join(', '), mapLabels: c.map_labels, interval: c.interval_minutes,
  }
}

const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)

/** Checks the counts the server enforces, so the dialog can say so before a request. */
export function draftError(d: IssueDraft): FieldErrorState | null {
  if (!d.host.trim() && !providerInfo(d.provider).fixed) {
    return { field: 'host', message: d.provider === 'github' || d.provider === 'gitlab' ? t('Enter the address of GitHub, GitLab or your own instance.') : t('Enter the address of your server.') }
  }
  if (!d.id && !d.token.trim()) return { field: 'token', message: t('Paste a personal access token.') }
  if (d.scope !== 'assigned' && list(d.repositories).length === 0) return { field: 'repositories', message: t('List at least one repository or project.') }
  if (list(d.repositories).length > MAX_REPOSITORIES) return { field: 'repositories', message: t('List at most {n} repositories or projects.', { n: MAX_REPOSITORIES }) }
  if (list(d.labels).length > MAX_LABELS) return { field: 'labels', message: t('List at most {n} labels.', { n: MAX_LABELS }) }
  return null
}

/** The request body of a draft; the token only when one was typed. */
export function draftBody(d: IssueDraft): IssueConnectionInput {
  const body: IssueConnectionInput = {
    host: d.host.trim(), name: d.name.trim(), project_id: d.projectId, map_labels: d.mapLabels, interval_minutes: d.interval,
    filter: { scope: d.scope, repositories: d.scope !== 'assigned' ? list(d.repositories) : [], labels: providerInfo(d.provider).labels ? list(d.labels) : [] },
  }
  if (!providerInfo(d.provider).labels) body.map_labels = false
  if (!d.id) body.provider = d.provider
  if (d.token.trim()) body.token = d.token.trim()
  return body
}

export function intervalLabel(m: number): string {
  return m < 60 ? t('Every {m} minutes', { m }) : m === 60 ? t('Every hour') : m < 1440 ? t('Every {h} hours', { h: m / 60 }) : t('Once a day')
}

/** Where a provider's user creates a token that can read issues. */
export function tokenPage(d: Pick<IssueDraft, 'provider' | 'host'>): string {
  const info = providerInfo(d.provider)
  return info.tokenPage(d.host.trim().replace(/\/+$/, '') || info.host)
}

/** The token field's hint: what the token needs and that it is never shown again. */
function tokenHint(d: IssueDraft): string {
  if (d.id) return t('Leave empty to keep the stored token. It is never shown again.')
  if (d.provider === 'github') return t('A token with read access to issues (classic: the repo scope). It is never shown again.')
  if (d.provider === 'gitlab') return t('A token with the read_api scope. It is never shown again.')
  return t('A token that can read your issues. It is never shown again.')
}

/** "More options" opens by itself when label mapping or the interval differs from its default. */
export function moreOptionsOpen(d: IssueDraft): boolean {
  return d.mapLabels || d.interval !== newDraft().interval || !!d.name.trim()
}

export interface IssueEditorProps {
  draft: IssueDraft
  projects: readonly Project[]
  busy: boolean
  connected: boolean
  error: FieldErrorState | null
  /** An error that names no field. */
  general: string | null
  onChange: (d: IssueDraft) => void
  onSave: () => void
  onClose: () => void
  /** Tests the stored connection's token (only for a saved connection). */
  onTest?: () => void
}

/** One numbered step of the editor. */
function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="space-y-3" aria-labelledby={`issue-step-${n}`} data-issue-step={n}>
      <h3 id={`issue-step-${n}`} className="flex items-center gap-2 text-body font-semibold text-default">
        <span aria-hidden className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-accent-soft text-meta text-on-accent-soft">{n}</span>
        {title}
      </h3>
      {children}
    </section>
  )
}

/** Step 1: the service and its host; a hosted-only service asks for no host, github.com is read-only. */
function WhereStep({ d, set, at }: { d: IssueDraft; set: (p: Partial<IssueDraft>) => void; at: (f: string) => string | undefined }) {
  const info = providerInfo(d.provider)
  const fixedHost = d.provider === 'github' && d.host === info.host
  const pick = (id: IssueProvider) => {
    const next = providerInfo(id)
    const keepHost = d.host.trim() !== '' && !PROVIDERS.some((p) => p.host === d.host)
    set({ provider: id, host: next.fixed || !keepHost ? next.host : d.host, labels: next.labels ? d.labels : '', mapLabels: next.labels && d.mapLabels, ...(d.scope === 'all' && !ALL_ISSUES.has(id) ? { scope: 'repositories' as const } : {}) })
  }
  const hostHint = d.provider === 'github' ? (fixedHost ? t('GitHub’s public service.') : t('gitlab.com or the address of your own instance.'))
    : d.provider === 'gitlab' ? t('gitlab.com or the address of your own instance.') : t('The address of your own server.')
  return (
    <Step n={1} title={t('Where')}>
      <Field label={t('Service')}>
        <Select aria-label={t('Service')} value={d.provider} disabled={!!d.id} data-issue-provider-select onChange={(e) => pick(e.target.value as IssueProvider)}>
          {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </Field>
      {!info.fixed && (
        <Field label={t('Host')} description={hostHint} error={at('host')}>
          <Input aria-label={t('Host')} type="url" value={d.host} readOnly={fixedHost} placeholder={info.hostExample} onChange={(e) => set({ host: e.target.value })} />
        </Field>
      )}
    </Step>
  )
}

/** Step 3's filter and "More options" (name, label mapping, interval). */
function FilterFields({ d, set, at }: { d: IssueDraft; set: (p: Partial<IssueDraft>) => void; at: (f: string) => string | undefined }) {
  const info = providerInfo(d.provider)
  return (
    <>
      <Field label={t('Issues')} error={at('scope')}>
        <Select aria-label={t('Which issues')} value={d.scope} onChange={(e) => set({ scope: e.target.value as IssueDraft['scope'] })}>
          <option value="assigned">{t('Assigned to you')}</option>
          <option value="repositories">{placesScopeLabel(info.places)}</option>
          {ALL_ISSUES.has(d.provider) && <option value="all">{allScopeLabel(info.places)}</option>}
        </Select>
      </Field>
      {d.scope !== 'assigned' && (
        <Field label={placesFieldLabel(info.places)} description={t('Comma-separated, up to {n}.', { n: MAX_REPOSITORIES })} error={at('repositories')}>
          <Input aria-label={placesFieldLabel(info.places)} placeholder={info.placesExample} value={d.repositories} onChange={(e) => set({ repositories: e.target.value })} />
        </Field>
      )}
      {info.labels && (
        <Field label={t('Only with these labels')} description={t('Comma-separated, up to {n}; an issue needs all of them.', { n: MAX_LABELS })} error={at('labels')}>
          <Input aria-label={t('Only with these labels')} value={d.labels} onChange={(e) => set({ labels: e.target.value })} />
        </Field>
      )}
    </>
  )
}

function MoreOptions({ d, set, at }: { d: IssueDraft; set: (p: Partial<IssueDraft>) => void; at: (f: string) => string | undefined }) {
  return (
    <details className="group rounded-control border border-default px-3 py-2" open={moreOptionsOpen(d) || !!at('name') || !!at('interval_minutes')} data-issue-more>
      <summary className="text-body font-medium text-default">{t('More options')}</summary>
      <div className="mt-3 space-y-4">
        <Field label={t('Name')} description={t('Optional; the host is used otherwise.')} error={at('name')}>
          <Input aria-label={t('Connection name')} value={d.name} maxLength={100} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        {providerInfo(d.provider).labels && <Switch checked={d.mapLabels} onChange={(mapLabels) => set({ mapLabels })} label={t('Use issue labels as labels')} />}
        <Field label={t('Check for changes')} error={at('interval_minutes')}>
          <Select aria-label={t('Check for changes')} value={String(d.interval)} onChange={(e) => set({ interval: Number(e.target.value) })}>
            {INTERVALS.map((m) => <option key={m} value={m}>{intervalLabel(m)}</option>)}
          </Select>
        </Field>
      </div>
    </details>
  )
}

/**
 * The editor in three numbered steps (settings-refresh D9; issue-connections
 * "Connection editor"): Where, Access, Which issues and where they go, with
 * "More options" for the name, label mapping and the interval, and Test and Save
 * in a bar that stays visible while the steps scroll.
 */
export function IssueEditor({ draft: d, projects, busy, connected, error, general, onChange, onSave, onClose, onTest }: IssueEditorProps) {
  const at = (field: string) => (error?.field === field ? error.message : undefined)
  const set = (patch: Partial<IssueDraft>) => onChange({ ...d, ...patch })
  return (
    <Dialog title={d.id ? t('Edit issue connection') : t('Connect issues')} onClose={onClose} size="lg" placement="side" testId="issue-editor">
      <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); onSave() }} noValidate>
        <WhereStep d={d} set={set} at={at} />
        <Step n={2} title={t('Access')}>
          <Field label={d.id ? t('Replace token') : t('Token')} error={at('token')}
            description={<>{tokenHint(d)}{' '}
              <a href={tokenPage(d)} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">{t('Create a token')}</a></>}>
            <Input aria-label={d.id ? t('Replace token') : t('Token')} type="password" autoComplete="off" spellCheck={false} value={d.token} placeholder={providerInfo(d.provider).tokenShape}
              onChange={(e) => set({ token: e.target.value })} />
          </Field>
        </Step>
        <Step n={3} title={t('Which issues and where they go')}>
          <Field label={t('Add tasks to')} error={at('project_id')}>
            <ProjectPickerField label={t('Add tasks to')} projects={projects} value={d.projectId} rankContext="issues.target" onChange={(projectId) => set({ projectId })} />
          </Field>
          <FilterFields d={d} set={set} at={at} />
        </Step>
        <MoreOptions d={d} set={set} at={at} />
        {general && <Notice tone="danger">{general}</Notice>}
        <div className="sticky -bottom-4 -mx-4 flex justify-end gap-2 border-t border-default bg-surface px-4 py-3" data-issue-actions>
          <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          {/* Why Test is off, in the dialog itself: a disabled button cannot open a tooltip (ux-fixes-phone). */}
          {!d.id && <p id="issue-test-hint" className="me-auto self-center text-meta text-muted" data-issue-test-hint>{t('Save the connection first, then test it.')}</p>}
          <Button variant="secondary" disabled={!connected || !d.id || !onTest} onClick={onTest} data-issue-test
            aria-describedby={d.id ? undefined : 'issue-test-hint'}>{t('Test')}</Button>
          <Button variant="primary" type="submit" busy={busy} disabled={!connected}>{d.id ? t('Save') : t('Connect')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
