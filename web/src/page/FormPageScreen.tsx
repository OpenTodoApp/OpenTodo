// The public form page (OpenSpec change desk-forms, task 3.5): /f/<token> draws a
// request form from GET /api/v1/forms/{token} and sends it to .../submit, values
// before files; /f/<token>?embed=1 is the same form without the page's margins, for
// a site that frames it. /f/confirm#<secret> is the mailed confirmation: it posts
// the secret only when the button is pressed, never on load, so a mail scanner
// that opens the link confirms nothing. No cookies are sent and nothing is stored.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ERROR_MESSAGES } from '../lib/i18n/errors'
import { t } from '../lib/i18n'
import { defaultPriorityName } from '../lib/priority'
import { Button, Field, IconButton, Input, Notice, Select, Textarea } from '../ui'
import { Ended } from './TaskPageScreen'
import { accentAttrs, FormHeading } from './FormLook'
import type { FormAccent } from '../lib/types'

/** A field as the form API serves it (forms.go handleFormDefinition). */
export interface PublicFormField { key: string; label: string; help?: string; required?: boolean; kind: string; options?: string[] }

export interface PublicForm {
  name: string
  fields: PublicFormField[]
  attachments: boolean
  files: { maxFiles: number; maxFileBytes: number; types: string[] } | null
  confirmEmail: boolean
  honeypot: string
  stamp: string
  /** The form's look (desk-form-look): the logo's version (0: none), the name beside it, the introduction and the colour. */
  logo?: number
  brand?: string
  intro?: string
  accent?: FormAccent | null
}

/** What a submission or a confirmation answers. */
export interface FormSent { confirmation: string; redirectUrl: string; pageLink: string; emailed: boolean; confirmEmail: boolean }

type Failure = { status: number; code: string; message: string }

async function call<T>(path: string, init: RequestInit = {}): Promise<T | Failure> {
  let res: Response
  try {
    res = await fetch(path, { ...init, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })
  } catch {
    return { status: 0, code: 'network', message: '' }
  }
  const data = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } }
  if (!res.ok) return { status: res.status, code: data.error?.code ?? 'error', message: data.error?.message ?? '' }
  return data as T
}

const failed = (r: unknown): r is Failure => typeof (r as Failure).status === 'number' && typeof (r as Failure).code === 'string'

/** The message for a failed submission or confirmation, in the page's language. */
function failureText(f: Failure): string {
  if (f.code === 'network') return t('That did not go through. Check the connection and try again.')
  if (f.status === 429) return t('Too many requests from this network. Wait a minute, then reload the page.')
  const source = ERROR_MESSAGES[f.code]
  return source ? t(source, { detail: f.message }) : t('That did not go through. Check the connection and try again.')
}

/** The token in /f/<token>, or "" when the address has none. */
export function formTokenFromPath(path: string): string {
  const m = /^\/f\/([^/]+)/.exec(path)
  return m ? decodeURIComponent(m[1]) : ''
}

export function FormPageScreen({ path, search, hash }: { path: string; search: string; hash: string }) {
  const token = formTokenFromPath(path)
  const embed = new URLSearchParams(search).get('embed') === '1'
  // The form's colour, once the form is loaded (desk-form-look D3): on the whole page, so Send, links and focus take it.
  const [accent, setAccent] = useState<FormAccent | null>(null)
  return (
    <main {...accentAttrs(accent)} className={embed ? 'w-full bg-canvas p-4' : 'mx-auto min-h-dvh w-full max-w-xl bg-canvas px-4 pb-8 pt-[max(2rem,var(--safe-top))] sm:px-6'} data-screen="request-form">
      {token === 'confirm' ? <ConfirmForm secret={hash.replace(/^#/, '')} /> : <RequestForm token={token} search={search} embed={embed} onAccent={setAccent} />}
    </main>
  )
}

type Load = { kind: 'loading' } | { kind: 'gone' } | { kind: 'failed'; text: string } | { kind: 'ready'; form: PublicForm }

function RequestForm({ token, search, embed, onAccent }: { token: string; search: string; embed: boolean; onAccent: (a: FormAccent | null) => void }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [sent, setSent] = useState<FormSent | null>(null)
  useEffect(() => {
    if (!token) return setLoad({ kind: 'gone' })
    void call<PublicForm>(`/api/v1/forms/${encodeURIComponent(token)}`).then((r) => {
      if (!failed(r)) {
        setLoad({ kind: 'ready', form: r })
        onAccent(r.accent ?? null)
      }
      else if (r.status === 404) setLoad({ kind: 'gone' })
      else setLoad({ kind: 'failed', text: failureText(r) })
    })
  }, [token, onAccent])
  if (sent) return <Sent sent={sent} />
  if (load.kind === 'loading') return <p className="text-body text-muted" data-story-pending>{t('Loading…')}</p>
  if (load.kind === 'gone') return <Ended title={t(ERROR_MESSAGES.form_invalid)} body={t('The link was revoked or has expired. Ask the person who sent it for a new one.')} />
  if (load.kind === 'failed') return <Notice tone="warning">{load.text}</Notice>
  return <RequestFormView token={token} form={load.form} search={search} embed={embed} onSent={setSent} />
}

/** The values a visitor starts with: query parameters named by a field's key prefill it (spec "Prefilled from a sticker"). */
function prefill(form: PublicForm, search: string): Record<string, string> {
  const q = new URLSearchParams(search)
  const out: Record<string, string> = {}
  for (const f of form.fields) {
    const v = q.get(f.key)
    if (v !== null) out[f.key] = v
  }
  return out
}

/** The form with its fields, the requester's name and email, the hidden field and the files; exported for tests and stories. */
export function RequestFormView({ token, form, search = '', embed = false, onSent }: { token: string; form: PublicForm; search?: string; embed?: boolean; onSent: (s: FormSent) => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => prefill(form, search))
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const honeypot = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const maxFiles = form.files?.maxFiles ?? 0

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    // Values before files (desk-forms 2.8): the server checks the stamp before it reads a file.
    const body = new FormData()
    body.append('stamp', form.stamp)
    body.append(form.honeypot, honeypot.current?.value ?? '')
    body.append('name', name.trim())
    body.append('email', email.trim())
    for (const f of form.fields) if (values[f.key]) body.append(f.key, values[f.key])
    for (const file of files) body.append('file', file, file.name)
    const r = await call<FormSent>(`/api/v1/forms/${encodeURIComponent(token)}/submit`, { method: 'POST', body })
    setBusy(false)
    if (failed(r)) return setError(failureText(r))
    if (r.redirectUrl) {
      window.location.assign(r.redirectUrl)
      return
    }
    onSent(r)
  }

  const label = (f: { label: string; required?: boolean }) => (f.required ? `${f.label} *` : f.label)
  return (
    <form className="space-y-4" onSubmit={(e) => void submit(e)} data-request-form>
      <FormHeading name={form.name} embed={embed} look={{
        brand: form.brand, intro: form.intro,
        logoUrl: form.logo ? `/api/v1/forms/${encodeURIComponent(token)}/logo?v=${form.logo}` : undefined,
      }} />
      {form.fields.map((f) => (
        <Field key={f.key} label={<span className="user-text">{label(f)}</span>} description={f.help || undefined}>
          <Control field={f} value={values[f.key] ?? ''} onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))} />
        </Field>
      ))}
      <Field label={`${t('Your name')} *`}><Input value={name} required maxLength={40} autoComplete="name" onChange={(e) => setName(e.target.value)} data-form-name /></Field>
      <Field label={`${t('Your email')} *`}><Input type="email" value={email} required autoComplete="email" onChange={(e) => setEmail(e.target.value)} data-form-email /></Field>
      {/* The hidden field a person never fills (desk-forms D5): out of sight and out of the tab order. */}
      <input ref={honeypot} name={form.honeypot} tabIndex={-1} autoComplete="off" aria-hidden className="absolute -start-[10000px] h-px w-px overflow-hidden" data-form-honeypot />
      {form.attachments && form.files && (
        <div className="space-y-2">
          {files.length > 0 && (
            <ul className="space-y-1" aria-label={t('Attached files')}>
              {files.map((file, i) => (
                <li key={`${file.name}-${i}`} className="flex items-center gap-2 text-body">
                  <span className="user-text min-w-0 flex-1 truncate">{file.name}</span>
                  <IconButton size="sm" icon="x" label={t('Remove')} onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))} />
                </li>
              ))}
            </ul>
          )}
          {files.length < maxFiles && <Button variant="secondary" icon="paperclip" onClick={() => picker.current?.click()} data-form-attach>{t('Attach files')}</Button>}
          <input ref={picker} type="file" multiple hidden accept={form.files.types.join(',')} aria-label={t('Attach files')} data-form-files
            onChange={(e) => {
              const chosen = [...(e.target.files ?? [])]
              e.target.value = ''
              setFiles((fs) => [...fs, ...chosen].slice(0, maxFiles))
            }} />
        </div>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      <Button type="submit" variant="primary" busy={busy} data-form-send>{t('Send')}</Button>
    </form>
  )
}

/** A field's control, by the kind the server names (forms.go publicKind). */
function Control({ field, value, onChange }: { field: PublicFormField; value: string; onChange: (v: string) => void }) {
  const required = !!field.required
  switch (field.kind) {
    case 'textarea':
      return <Textarea rows={4} value={value} required={required} onChange={(e) => onChange(e.target.value)} />
    case 'priority':
    case 'choice': {
      const opts = field.kind === 'priority' ? [1, 2, 3, 4].map((n) => ({ value: String(n), label: defaultPriorityName(n) })) : (field.options ?? []).map((o) => ({ value: o, label: o }))
      return (
        <Select value={value} required={required} onChange={(e) => onChange(e.target.value)}>
          {[<option key="" value="" />, ...opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)]}
        </Select>
      )
    }
    case 'checkbox':
      return <input type="checkbox" className="h-4 w-4" checked={value === 'true'} required={required} onChange={(e) => onChange(e.target.checked ? 'true' : '')} />
    default:
      return <Input type={field.kind === 'date' ? 'date' : field.kind === 'number' ? 'number' : field.kind === 'link' ? 'url' : 'text'} value={value} required={required} onChange={(e) => onChange(e.target.value)} />
  }
}

/** After sending: the form's confirmation text, the request page's link once (no email confirmation), or the ask to check the mail. */
export function Sent({ sent }: { sent: FormSent }) {
  if (sent.confirmEmail && !sent.confirmation) return <h1 className="text-h1 font-semibold text-strong" role="status" data-form-check-email>{t('Check your email')}</h1>
  return (
    <div className="space-y-3" role="status" data-form-sent>
      <h1 className="user-text text-h1 font-semibold text-strong">{sent.confirmation || t('Thanks, we got your request.')}</h1>
      {sent.pageLink && <p className="text-body"><a className="break-all text-accent underline" href={sent.pageLink} data-form-page-link>{sent.pageLink}</a></p>}
    </div>
  )
}

function ConfirmForm({ secret }: { secret: string }) {
  const [sent, setSent] = useState<FormSent | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (sent) return <Sent sent={sent} />
  const confirm = async () => {
    setBusy(true)
    setError('')
    const r = await call<FormSent>('/api/v1/forms/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret }) })
    setBusy(false)
    if (!failed(r)) return setSent(r)
    setError(r.status === 404 && r.code !== 'form_invalid' ? t(ERROR_MESSAGES.confirmation_invalid) : failureText(r))
  }
  return (
    <div className="space-y-3" data-form-confirm>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="primary" busy={busy} disabled={!secret} onClick={() => void confirm()} data-form-confirm-button>{t('Confirm email')}</Button>
    </div>
  )
}
