// A request form's public page (OpenSpec change desk-forms, design D4, D5; task 3.5):
// the form a desk shares at /f/<token>, opened without an account, and the email
// confirmation at /f/confirm#<secret>. Its own chunk of the task page document: no
// app shell, no local database, nothing stored. `?embed=1` draws it without the
// page's frame for a website the form allows. The language follows the browser.
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { formApi, FormError, formToken, submissionBody, type PublicField, type PublicForm, type Sent } from '../lib/formPageApi'
import { t } from '../lib/i18n'
import { ERROR_MESSAGES } from '../lib/i18n/errors'
import { priorityName } from '../lib/priority'
import { Button, IconButton, LinkButton } from '../ui/Button'
import { ErrorText } from '../ui/ErrorText'
import { Field, Input, Select, Textarea } from '../ui/Field'
import { Icon } from '../ui/Icon'

/** The server takes a submission sent this long after the form was served at the earliest (D5: 3 s, with room for the clocks). */
export const MIN_FILL_MS = 3_500
/** The requester's name: 1 to 40 characters on one line (D3). */
const NAME_MAX = 40
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** A code's words, from the translated server messages. */
const refusal = (code: string): string => {
  if (code === 'network') return t('Not available offline.')
  const source = ERROR_MESSAGES[code]
  return source ? t(source) : t('Something went wrong.')
}

/** The page's frame: the whole window, or nothing but the content inside another site's frame. */
function Frame({ embed, children }: { embed: boolean; children: ReactNode }) {
  return embed
    ? <main className="w-full p-1" data-form-page data-embed>{children}</main>
    : <main className="mx-auto min-h-dvh w-full max-w-xl bg-canvas px-4 pb-8 pt-[max(2rem,var(--safe-top))] sm:px-6 sm:pt-16" data-form-page>{children}</main>
}

/** An outcome; it takes the focus when it replaces what the visitor pressed, so a keyboard or screen reader carries on from it. */
function Message({ title, children }: { title: string; children?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (document.activeElement === document.body) heading.current?.focus() }, [])
  return (
    <div className="space-y-3" role="status">
      <h1 ref={heading} tabIndex={-1} className="text-h1 font-semibold text-default outline-none">{title}</h1>
      {children}
    </div>
  )
}

export function FormPageScreen({ path, search, hash }: { path: string; search: string; hash: string }) {
  const embed = new URLSearchParams(search).get('embed') === '1'
  if (/^\/f\/confirm\/?$/.test(path)) return <ConfirmScreen secret={hash.replace(/^#/, '')} embed={embed} />
  return <FormScreen token={formToken(path)} search={search} embed={embed} />
}

type FormState =
  | { kind: 'loading' }
  | { kind: 'failed'; code: string }
  | { kind: 'ready'; form: PublicForm; servedAt: number }
  | { kind: 'sent'; sent: Sent; email: string }

function FormScreen({ token, search, embed }: { token: string; search: string; embed: boolean }) {
  const [state, setState] = useState<FormState>({ kind: 'loading' })

  useEffect(() => {
    if (!token) return setState({ kind: 'failed', code: 'form_invalid' })
    let live = true
    formApi.get(token).then(
      (form) => { if (live) setState({ kind: 'ready', form, servedAt: Date.now() }) },
      (err) => { if (live) setState({ kind: 'failed', code: err instanceof FormError && err.status !== 404 ? err.code : 'form_invalid' }) },
    )
    return () => { live = false }
  }, [token])

  useEffect(() => {
    if (state.kind === 'ready') document.title = state.form.name
  }, [state])

  return (
    <Frame embed={embed}>
      {state.kind === 'loading' && <p className="text-body text-muted" data-story-pending>{t('Loading…')}</p>}
      {state.kind === 'failed' && <Message title={refusal(state.code)} />}
      {state.kind === 'ready' && (
        <RequestForm token={token} form={state.form} servedAt={state.servedAt} prefill={new URLSearchParams(search)}
          onSent={(sent, email) => setState({ kind: 'sent', sent, email })}
          onRefresh={(form) => setState({ kind: 'ready', form, servedAt: Date.now() })} />
      )}
      {state.kind === 'sent' && <SentView sent={state.sent} email={state.email} embed={embed} />}
    </Frame>
  )
}

/** What is wrong with a value, or "" (the server's own checks, D3, D5). */
function fieldProblem(f: Pick<PublicField, 'kind' | 'required'>, value: string): string {
  const v = value.trim()
  if (!v) return f.required ? t('Fill in this field.') : ''
  if (f.kind === 'number' && !Number.isFinite(Number(v))) return t('Enter a number.')
  if (f.kind === 'link' && !/^https?:\/\/\S+$/i.test(v)) return t('Enter a link that starts with https://')
  return ''
}

/** Every problem of a filled form by key (`name`, `email`, `attachments` and the fields' keys). */
export function problems(form: PublicForm, values: Readonly<Record<string, string>>, files: readonly File[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of form.fields) {
    const p = fieldProblem(f, values[f.key] ?? '')
    if (p) out[f.key] = p
  }
  const name = (values.name ?? '').trim()
  if (!name) out.name = t('Fill in this field.')
  else if ([...name].length > NAME_MAX) out.name = t('Use at most {n} characters.', { n: NAME_MAX })
  const email = (values.email ?? '').trim()
  if (!email) out.email = t('Fill in this field.')
  else if (!EMAIL.test(email)) out.email = t('Enter an email address.')
  const limits = form.files
  if (files.length && limits) {
    const types = new Set(limits.types)
    const bad = files.find((f) => !types.has(/\.[^.]+$/.exec(f.name.toLowerCase())?.[0] ?? ''))
    if (files.length > limits.maxFiles || files.some((f) => f.size > limits.maxFileBytes)) out.attachments = filesRule(limits)
    else if (bad) out.attachments = t('“{name}” can’t be attached. Attach a PDF, an image or an office document.', { name: bad.name })
  }
  return out
}

const megabytes = (n: number) => `${Math.max(1, Math.round(n / (1 << 20)))} MB`
const filesRule = (l: NonNullable<PublicForm['files']>) => t('{n, plural, one {At most # file of {size}.} other {At most # files of {size} each.}}', { n: l.maxFiles, size: megabytes(l.maxFileBytes) })

/** The key a server message names ("title: required" → "title"). */
function keyOf(detail: string, keys: readonly string[]): string {
  const key = detail.split(':')[0].trim()
  return keys.includes(key) ? key : ''
}

function RequestForm({ token, form, servedAt, prefill, onSent, onRefresh }: {
  token: string; form: PublicForm; servedAt: number; prefill: URLSearchParams
  onSent: (sent: Sent, email: string) => void; onRefresh: (form: PublicForm) => void
}) {
  // Prefill (D4): query parameters named by a field's key fill it and stay editable.
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(
    form.fields.flatMap((f) => (prefill.has(f.key) ? [[f.key, prefill.get(f.key)!]] : []))))
  const [files, setFiles] = useState<File[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState('')
  const [sending, setSending] = useState(false)
  const trap = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const set = (key: string, value: string) => {
    setValues((cur) => ({ ...cur, [key]: value }))
    if (errors[key]) setErrors(({ [key]: _gone, ...rest }) => rest)
  }

  const focusFirst = (found: Record<string, string>) => {
    const order = [...form.fields.map((f) => f.key), 'name', 'email', 'attachments']
    const key = order.find((k) => found[k])
    if (key) requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus())
  }

  const send = async (current: PublicForm, served: number, retried: boolean): Promise<void> => {
    // A person who sends at once (a prefilled form) waits out the minimum fill time
    // instead of being taken for a bot (D5).
    const wait = served + MIN_FILL_MS - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    try {
      const sent = await formApi.submit(token, submissionBody(current, values, trap.current?.value ?? '', files))
      onSent(sent, (values.email ?? '').trim())
    } catch (err) {
      const e = err instanceof FormError ? err : new FormError(0, 'network')
      // A form open for a day: a fresh stamp, then once more.
      if (e.code === 'form_expired' && !retried) {
        try {
          const fresh = await formApi.get(token)
          onRefresh(fresh)
          return await send(fresh, Date.now(), true)
        } catch (again) {
          return setNotice(refusal(again instanceof FormError ? again.code : 'network'))
        }
      }
      const keys = [...current.fields.map((f) => f.key), 'name', 'email', 'attachments']
      const key = e.code === 'invalid_input' ? keyOf(e.detail, keys) : e.code === 'attachment_too_large' ? 'attachments' : ''
      if (key) {
        const found = { [key]: key === 'attachments' && current.files ? filesRule(current.files) : / required$/.test(e.detail) ? t('Fill in this field.') : t('Check this field.') }
        setErrors(found)
        focusFirst(found)
      } else if (e.code === 'form_unavailable' && files.length) {
        setNotice(t('This form can’t take files right now. Send it without them, or try again later.'))
      } else {
        setNotice(e.code === 'form_invalid' ? refusal('form_invalid') : refusal(e.code))
      }
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (sending) return
    setNotice('')
    const found = problems(form, values, files)
    setErrors(found)
    if (Object.keys(found).length) return focusFirst(found)
    setSending(true)
    try {
      await send(form, servedAt, false)
    } finally {
      setSending(false)
    }
  }

  return (
    <form ref={formRef} noValidate onSubmit={submit} className="space-y-5" aria-labelledby="form-title" data-request-form>
      <h1 id="form-title" className="user-text text-h1 font-semibold text-default">{form.name}</h1>
      {form.fields.map((f) => (
        <FieldControl key={f.key} f={f} value={values[f.key] ?? ''} error={errors[f.key]} onChange={(v) => set(f.key, v)} />
      ))}
      <Field label={<Required>{t('Your name')}</Required>} error={errors.name}>
        <Input name="name" autoComplete="name" required aria-required maxLength={NAME_MAX} value={values.name ?? ''} onChange={(e) => set('name', e.target.value)} data-key="name" />
      </Field>
      <Field label={<Required>{t('Your email')}</Required>} error={errors.email}>
        <Input name="email" type="email" autoComplete="email" inputMode="email" spellCheck={false} required aria-required value={values.email ?? ''} onChange={(e) => set('email', e.target.value)} data-key="email" />
      </Field>
      {form.attachments && form.files && (
        <Files limits={form.files} files={files} error={errors.attachments}
          onChange={(next) => { setFiles(next); if (errors.attachments) setErrors(({ attachments: _gone, ...rest }) => rest) }} />
      )}
      {/* The honeypot (D5): out of sight and out of the tab order; a person leaves it empty. */}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label>{form.honeypot}<input ref={trap} name={form.honeypot} type="text" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
      </div>
      {notice && <ErrorText size="body" data-form-notice>{notice}</ErrorText>}
      <Button type="submit" variant="primary" busy={sending} className="w-full sm:w-auto" data-form-send>{t('Send')}</Button>
    </form>
  )
}

/** A required field's label: the mark is for the eye, `aria-required` tells a screen reader. */
function Required({ children }: { children: ReactNode }) {
  return <>{children}<span aria-hidden="true" className="text-muted"> *</span></>
}

function FieldControl({ f, value, error, onChange }: { f: PublicField; value: string; error?: string; onChange: (v: string) => void }) {
  const label = f.required ? <Required>{f.label}</Required> : f.label
  const common = { name: f.key, value, required: f.required, 'aria-required': f.required || undefined, 'data-key': f.key }
  if (f.kind === 'checkbox') {
    const id = `form-${f.key}`
    return (
      <div className="space-y-1">
        <label htmlFor={id} className="flex min-h-11 items-center gap-3 text-body text-default">
          <input id={id} type="checkbox" className="h-5 w-5 shrink-0 accent-(--ot-accent)" name={f.key} checked={value === 'true'} required={f.required}
            aria-invalid={error ? true : undefined} aria-describedby={[f.help && `${id}-help`, error && `${id}-err`].filter(Boolean).join(' ') || undefined}
            onChange={(e) => onChange(e.target.checked ? 'true' : '')} data-key={f.key} />
          <span className="user-text">{label}</span>
        </label>
        {f.help && <p id={`${id}-help`} className="user-text text-meta text-muted">{f.help}</p>}
        {error && <ErrorText id={`${id}-err`} role={undefined}>{error}</ErrorText>}
      </div>
    )
  }
  let control: ReactNode
  if (f.kind === 'textarea') control = <Textarea rows={5} maxLength={10_000} {...common} onChange={(e) => onChange(e.target.value)} />
  else if (f.kind === 'priority' || f.kind === 'choice') {
    const options = f.kind === 'priority' ? [1, 2, 3, 4].map((p) => [String(p), priorityName(p)]) : (f.options ?? []).map((o) => [o, o])
    control = (
      <Select {...common} onChange={(e) => onChange(e.target.value)}>
        <option value="" />
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </Select>
    )
  } else {
    const type = f.kind === 'date' ? 'date' : f.kind === 'number' ? 'number' : f.kind === 'link' ? 'url' : 'text'
    control = <Input type={type} inputMode={f.kind === 'number' ? 'decimal' : undefined} maxLength={f.kind === 'text' ? 500 : undefined} {...common} onChange={(e) => onChange(e.target.value)} />
  }
  return <Field label={<span className="user-text">{label}</span>} description={f.help ? <span className="user-text">{f.help}</span> : undefined} error={error}>{control}</Field>
}

/** The files a request carries (D5): picked in one or more goes, each removable. */
function Files({ limits, files, error, onChange }: { limits: NonNullable<PublicForm['files']>; files: File[]; error?: string; onChange: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const full = files.length >= limits.maxFiles
  return (
    <div className="space-y-2" role="group" aria-labelledby="form-files" aria-describedby="form-files-rule">
      <p id="form-files" className="text-body font-medium text-default">{t('Files')}</p>
      {files.length > 0 && (
        <ul className="space-y-1">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex min-h-11 items-center gap-2 rounded-control border border-default ps-3 pe-1">
              <Icon name="paperclip" size="sm" className="shrink-0 text-faint" />
              <span className="min-w-0 flex-1 truncate text-body text-default">{f.name}</span>
              <IconButton size="sm" icon="x" label={t('Remove {name}', { name: f.name })} onClick={() => onChange(files.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ul>
      )}
      <input ref={input} type="file" multiple hidden accept={limits.types.join(',')} data-key="attachments-input"
        onChange={(e) => { onChange([...files, ...(e.target.files ? [...e.target.files] : [])]); e.target.value = '' }} />
      <Button icon="paperclip" disabled={full} onClick={() => input.current?.click()} data-key="attachments" aria-describedby={error ? 'form-files-err' : undefined}>{t('Attach files')}</Button>
      <p id="form-files-rule" className="text-meta text-muted">{filesRule(limits)}</p>
      {error && <ErrorText id="form-files-err">{error}</ErrorText>}
    </div>
  )
}

/** After sending: check your email, the link to keep, or the desk's own text. */
export function SentView({ sent, email, embed }: { sent: Sent; email?: string; embed: boolean }) {
  if (sent.confirmEmail) {
    return (
      <Message title={t('Check your email')}>
        <p className="text-body text-muted" data-sent-confirm>
          {email ? t('Open the link we sent to {email} to confirm your request. It works for 24 hours.', { email }) : t('Open the link we sent you to confirm your request. It works for 24 hours.')}
        </p>
      </Message>
    )
  }
  return (
    <Message title={t('Request sent')}>
      {sent.confirmation && <p className="user-text whitespace-pre-line text-body text-default" data-sent-text>{sent.confirmation}</p>}
      {sent.pageLink
        ? <PageLink link={sent.pageLink} embed={embed} />
        : sent.emailed && <p className="text-body text-muted" data-sent-emailed>{t('We emailed you a link to follow your request.')}</p>}
      {/* Where the desk sends its visitors: a link, never a jump, so the page's link is read first (D8). */}
      {/^https?:\/\//i.test(sent.redirectUrl) && (
        <LinkButton href={sent.redirectUrl} target={embed ? '_top' : undefined} rel="noopener noreferrer" iconEnd="arrow-right">{t('Continue')}</LinkButton>
      )}
    </Message>
  )
}

/** The request page's link, shown once (D8: nobody proved the address, so it is never mailed). */
function PageLink({ link, embed }: { link: string; embed: boolean }) {
  // The Clipboard API alone: CopyButton would split a shared chunk off the app's first load.
  const [copied, setCopied] = useState(false)
  const copy = () => navigator.clipboard?.writeText(link).then(() => setCopied(true), () => undefined)
  return (
    <div className="space-y-2" data-sent-link>
      <Field label={t('Keep this link to follow your request')}>
        <Input readOnly value={link} spellCheck={false} onFocus={(e) => e.currentTarget.select()} data-sent-link-value />
      </Field>
      <div className="flex flex-wrap gap-2">
        {typeof navigator.clipboard?.writeText === 'function' && <Button icon="copy" onClick={copy} data-sent-copy>{copied ? t('Copied') : t('Copy link')}</Button>}
        <LinkButton href={link} target={embed ? '_blank' : undefined} variant="ghost" iconEnd="arrow-right">{t('Open')}</LinkButton>
      </div>
    </div>
  )
}

type ConfirmState =
  | { kind: 'ready' }
  | { kind: 'failed'; code: string }
  | { kind: 'sent'; sent: Sent }

/**
 * /f/confirm#<secret> (D5): the secret stays in the fragment and is posted only when
 * the visitor presses Confirm, never on load, so a mail scanner that opens the link,
 * scripts and all, creates nothing.
 */
export function ConfirmScreen({ secret, embed }: { secret: string; embed: boolean }) {
  const [state, setState] = useState<ConfirmState>(secret ? { kind: 'ready' } : { kind: 'failed', code: 'confirmation_invalid' })

  const confirm = async () => {
    try {
      const sent = await formApi.confirm(secret)
      // Used up: the address keeps no secret once the request exists.
      history.replaceState(null, '', window.location.pathname)
      setState({ kind: 'sent', sent })
    } catch (err) {
      setState({ kind: 'failed', code: err instanceof FormError ? err.code : 'network' })
    }
  }

  return (
    <Frame embed={embed}>
      {state.kind === 'ready' && (
        <div className="space-y-4">
          <h1 className="text-h1 font-semibold text-default">{t('Confirm your request')}</h1>
          <Button variant="primary" onClick={confirm} className="w-full sm:w-auto" data-confirm-button>{t('Confirm')}</Button>
        </div>
      )}
      {state.kind === 'failed' && (
        <Message title={refusal(state.code)}>
          {(state.code === 'rate_limited' || state.code === 'network' || state.code === 'form_unavailable') && (
            <Button onClick={() => setState({ kind: 'ready' })} data-confirm-retry>{t('Try again')}</Button>
          )}
        </Message>
      )}
      {state.kind === 'sent' && <SentView sent={state.sent} embed={embed} />}
    </Frame>
  )
}
