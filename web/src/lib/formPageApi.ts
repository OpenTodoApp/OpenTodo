// The visitor's side of a request form (OpenSpec change desk-forms, design D4, D5):
// the form as the server serves it, the submission and the email confirmation. No
// cookies are sent, even from a browser that holds a session. Kept apart from
// api.ts so the form page's chunk stays small.

/** A field as the form page draws it (forms.go publicKind). */
export interface PublicField {
  key: string
  label: string
  help?: string
  required?: boolean
  /** text, textarea, priority, date, or a custom field's type (number, choice, link, checkbox). */
  kind: string
  options?: string[]
}

export interface PublicForm {
  name: string
  fields: PublicField[]
  attachments: boolean
  files: { maxFiles: number; maxFileBytes: number; types: string[] } | null
  confirmEmail: boolean
  /** The field a person leaves empty (a bot fills it). */
  honeypot: string
  /** The signed time the form was served. */
  stamp: string
}

/** What the server answers once a submission or a confirmation went through. */
export interface Sent {
  confirmation: string
  redirectUrl: string
  /** The request page's link, to show once; "" when it was mailed or nothing was created yet. */
  pageLink: string
  emailed: boolean
  /** The request waits for the email confirmation (202). */
  confirmEmail: boolean
}

/** A refused or failed request: the server's code and message, or "network" when it could not be reached. */
export class FormError extends Error {
  constructor(readonly status: number, readonly code: string, readonly detail = '') {
    super(code)
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, { ...init, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })
  } catch {
    throw new FormError(0, 'network')
  }
  const data = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } }
  if (!res.ok) throw new FormError(res.status, data.error?.code ?? 'error', data.error?.message ?? '')
  return data as T
}

/** The token in /f/<token>, or "" when the address has none. */
export function formToken(path: string): string {
  return /^\/f\/([A-Za-z0-9_-]+)\/?$/.exec(path)?.[1] ?? ''
}

/**
 * The submission's body. Its values come before its files: the server checks the
 * stamp, the honeypot and the daily cap when the first file part arrives (D5).
 */
export function submissionBody(form: Pick<PublicForm, 'honeypot' | 'stamp'>, values: Readonly<Record<string, string>>, trap: string, files: readonly File[]): FormData {
  const body = new FormData()
  body.append('stamp', form.stamp)
  body.append(form.honeypot, trap)
  for (const [key, value] of Object.entries(values)) if (value !== '') body.append(key, value)
  for (const f of files) body.append('files', f, f.name)
  return body
}

const base = (token: string) => `/api/v1/forms/${encodeURIComponent(token)}`

export const formApi = {
  get: (token: string) => call<PublicForm>(base(token)),
  submit: (token: string, body: FormData) => call<Sent>(`${base(token)}/submit`, { method: 'POST', body }),
  /** Only on the visitor's press: a link scanner that opens the page confirms nothing (D5). */
  confirm: (secret: string) => call<Sent>('/api/v1/forms/confirm', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret }),
  }),
}
