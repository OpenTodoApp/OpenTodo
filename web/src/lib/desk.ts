// Service desks and request forms in the app (OpenSpec change desk-forms): desk
// mode on a project, the desk's forms (the synced `form` entity), a request's
// status, and the form links, which are server data. Every data write is an op
// through mutate(); only a form's link goes through REST (D4).
import { useLiveQuery } from 'dexie-react-hooks'
import { ApiError, request } from './api'
import { db, setMeta } from './db'
import { isEnabled } from './e2ee'
import { t } from './i18n'
import { uuid } from './ids'
import { useMeta } from './localData'
import { mutate } from './ops'
import type { RequestStatus } from './requests'
import type { Form, FormField, FormPresets } from './types'

/** At most this many forms per desk and fields per form (desk-forms D3). */
export const MAX_FORMS = 20
export const MAX_FORM_FIELDS = 20
/** Keys the form route reads itself (desk-forms D3). */
const RESERVED_KEYS = new Set(['name', 'email', 'website', 'stamp'])
/** The task fields a form field fills, besides the desk's custom fields (`field:<id>`). */
export const FORM_TARGETS = ['title', 'description', 'priority', 'due', 'deadline'] as const

const NO_FORMS: Form[] = []

/** A desk's live forms in their order. */
export function useDeskForms(projectId: string | null): Form[] {
  return useLiveQuery(async () => {
    if (!projectId) return NO_FORMS
    const rows = await db.forms.where('project_id').equals(projectId).toArray()
    return rows.filter((f) => !f.deleted_at).sort((a, b) => a.position - b.position || a.created_at - b.created_at)
  }, [projectId], NO_FORMS)
}

/** A form's fields; a sealed or unreadable list reads as none. */
export function fieldsOf(form: Pick<Form, 'fields'> | null | undefined): FormField[] {
  const f = form?.fields
  return Array.isArray(f) ? f : []
}

/** A form's presets, or none. */
export function presetsOf(form: Pick<Form, 'presets'> | null | undefined): FormPresets {
  const p = form?.presets
  return p && typeof p === 'object' ? p : {}
}

/** A field key from a label: lower-case letters, digits and hyphens, unique among `taken` and never a reserved key. */
export function fieldKey(label: string, taken: readonly string[]): string {
  const base = label.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'field'
  const used = new Set(taken)
  let key = base
  for (let n = 2; used.has(key) || RESERVED_KEYS.has(key); n++) key = `${base}-${n}`
  return key
}

/** Turn desk mode on or off (owner and admins; the menu offers it only to them). */
export async function setProjectDesk(projectId: string, on: boolean): Promise<void> {
  await mutate('project', projectId, { desk: on })
}

/** A new form with its required title field, last in the desk. Returns its id. */
export async function createForm(projectId: string, name: string, after: readonly Form[]): Promise<string> {
  const id = uuid()
  const position = after.reduce((m, f) => Math.max(m, f.position), 0) + 1
  const fields: FormField[] = [
    { key: 'subject', target: 'title', label: t('Subject'), required: true },
    { key: 'details', target: 'description', label: t('Details') },
  ]
  await mutate('form', id, {
    project_id: projectId, name: name.trim() || t('Request'), fields, presets: null, confirmation: '', redirect_url: '', origins: [],
    attachments: false, confirm_email: false, position, created_at: Date.now(), deleted_at: null,
  })
  return id
}

/** Change a form's own fields; each is its own op, so edits on two devices both win. */
export async function updateForm(id: string, patch: Partial<Pick<Form, 'name' | 'fields' | 'presets' | 'confirmation' | 'redirect_url' | 'origins' | 'brand' | 'intro' | 'accent'>>): Promise<void> {
  await mutate('form', id, patch)
}

/** Delete a form: its link stops answering at once (the server checks the form at use time). */
export async function deleteForm(id: string): Promise<void> {
  await mutate('form', id, { deleted_at: Date.now() })
}

/** Set a request's status (a menu, a board column): one op. */
export async function setRequestStatus(taskId: string, status: RequestStatus): Promise<void> {
  await mutate('task', taskId, { request_status: status })
}

/** Why desk mode can't be turned on here: the owner switch is off, or the account is encrypted; null when it can or the server can't be asked. */
export type DeskRefusal = 'off' | 'encrypted'

export async function deskRefusal(): Promise<DeskRefusal | null> {
  if (await isEnabled()) return 'encrypted'
  try {
    const r = await request<{ enabled: boolean }>('GET', '/api/v1/settings/desks')
    return r.enabled ? null : 'off'
  } catch {
    return null
  }
}

/** The refusal in words. */
export function deskRefusalText(r: DeskRefusal): string {
  return r === 'off'
    ? t('The server owner hasn’t turned on service desks.')
    : t('The server must read requests to serve forms, request pages and emails, so a desk can’t be in an end-to-end encrypted account.')
}

/** A form's live link, as the server keeps it: the secret is shown only when it is created. */
export interface FormLink { id: string; formId: string; createdAt: number; lastUsedAt: number | null }

/** The form's active link, or null without one. */
export async function formLink(formId: string): Promise<FormLink | null> {
  try {
    return await request<FormLink>('GET', `/api/v1/forms/${encodeURIComponent(formId)}/link`)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

/** Create the form's link, replacing an active one; the answer carries the link once. */
export function createFormLink(formId: string): Promise<FormLink & { link: string }> {
  return request<FormLink & { link: string }>('POST', `/api/v1/forms/${encodeURIComponent(formId)}/link`)
}

export function revokeFormLink(formId: string): Promise<void> {
  return request<void>('DELETE', `/api/v1/forms/${encodeURIComponent(formId)}/link`)
}

/** The HTML that embeds a form on a website the form allows. */
export function embedSnippet(link: string, name: string): string {
  const title = name.replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]!)
  return `<iframe src="${link}?embed=1" title="${title}" width="100%" height="720" style="border:0" loading="lazy"></iframe>`
}

/** An origin a form may be embedded by: https (or http) with a host, no path. */
export function originOf(text: string): string | null {
  try {
    const u = new URL(text.trim())
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.host ? u.origin : null
  } catch {
    return null
  }
}

/**
 * How a project's board draws its columns on this device: by section, by request
 * status (a desk, desk-forms D2) or by assignee (a project shared with others,
 * board-by-assignee). A choice the project no longer offers reads as sections.
 */
export type BoardColumnsBy = 'sections' | 'status' | 'assignee'
const columnsKey = (projectId: string) => `board.columns.${projectId}`

/** The column choices of a project's board: sections, then request status on a desk, then assignee on a project shared with others. */
export function boardColumnChoices(desk: boolean, shared: boolean): BoardColumnsBy[] {
  return ['sections', ...(desk ? ['status' as const] : []), ...(shared ? ['assignee' as const] : [])]
}

export function useBoardColumnsBy(projectId: string | null, offered: readonly BoardColumnsBy[]): BoardColumnsBy {
  const v = useMeta<unknown>(columnsKey(projectId ?? ''), 'sections')
  return offered.find((by) => by === v) ?? 'sections'
}

export async function setBoardColumnsBy(projectId: string, by: BoardColumnsBy): Promise<void> {
  await setMeta(columnsKey(projectId), by)
}
