// @vitest-environment happy-dom
// A request form's public page and its email confirmation (OpenSpec change
// desk-forms, design D4, D5, task 3.5): the fields as served, prefill, required
// fields, values before files, the stamp and the honeypot, the answers after
// sending, the refusals in words, and a confirmation sent only on the button.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formToken, submissionBody, type PublicForm } from '../lib/formPageApi'
import { act } from 'react'
import { click, render, type, waitFor } from '../ui/test-utils'
import { FormPageScreen } from './FormPageScreen'

const FORM: PublicForm = {
  name: 'Hardware problem',
  fields: [
    { key: 'subject', label: 'Subject', required: true, kind: 'text' },
    { key: 'details', label: 'Details', help: 'What happened?', kind: 'textarea' },
    { key: 'device', label: 'Device', kind: 'choice', options: ['Printer', 'Laptop'] },
  ],
  attachments: true,
  files: { maxFiles: 3, maxFileBytes: 10 << 20, types: ['.jpg', '.pdf', '.png'] },
  confirmEmail: false,
  honeypot: 'website',
  stamp: '1700000000000.abc',
}

interface Call { method: string; path: string; body?: BodyInit | null }
let calls: Call[] = []
let answer: (c: Call) => [number, unknown]

const ok = (body: unknown): [number, unknown] => [200, body]
const sent = { confirmation: 'Thanks, we got it.', redirectUrl: '', pageLink: 'https://todo.example/t/abc/request', emailed: false, confirmEmail: false }

beforeEach(() => {
  calls = []
  answer = (c) => (c.method === 'GET' ? ok(FORM) : [201, sent])
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    expect(init?.credentials).toBe('omit')
    const c = { method: init?.method ?? 'GET', path: input, body: init?.body }
    calls.push(c)
    const [status, body] = answer(c)
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  }))
  // The page waits out the server's minimum fill time from when the form arrived.
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const text = () => document.body.textContent ?? ''
const later = () => vi.setSystemTime(Date.now() + 10_000)

async function open(path = '/f/fl_token', search = '') {
  const r = await render(<FormPageScreen path={path} search={search} hash="" />)
  await waitFor(() => !!q('[data-request-form]'), 'the form')
  return r
}
async function fill(values: Record<string, string>) {
  for (const [key, v] of Object.entries(values)) await type(q<HTMLInputElement>(`[data-key="${key}"]`)!, v)
}
async function send() {
  later()
  await click(q('[data-form-send]')!)
}
const posts = () => calls.filter((c) => c.method === 'POST')

describe('the form page', () => {
  it('draws the served fields, with help, the required mark, prefill and the files', async () => {
    const r = await open('/f/fl_token', '?device=Printer&subject=E04&embed=1')
    expect(calls[0].path).toBe('/api/v1/forms/fl_token')
    expect(q('h1')!.textContent).toBe('Hardware problem')
    expect(document.title).toBe('Hardware problem')
    expect(q<HTMLInputElement>('[data-key="subject"]')!.value).toBe('E04')
    expect(q<HTMLInputElement>('[data-key="subject"]')!.getAttribute('aria-required')).toBe('true')
    expect(q<HTMLSelectElement>('[data-key="device"]')!.value).toBe('Printer')
    expect(text()).toContain('What happened?')
    expect(q('[data-key="name"]')).not.toBeNull()
    expect(q('[data-key="email"]')).not.toBeNull()
    expect(q<HTMLInputElement>('[data-key="attachments-input"]')!.accept).toBe('.jpg,.pdf,.png')
    // Embedded: no page frame (D4).
    expect(q('[data-form-page]')!.hasAttribute('data-embed')).toBe(true)
    // The honeypot is out of the tab order and hidden from screen readers.
    const trap = q<HTMLInputElement>('input[name="website"]')!
    expect(trap.tabIndex).toBe(-1)
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull()
    await r.unmount()
  })

  it('names every missing or invalid value and sends nothing', async () => {
    const r = await open()
    await fill({ email: 'not an address' })
    await send()
    await waitFor(() => text().includes('Fill in this field.'), 'the errors')
    expect(q('[data-key="subject"]')!.getAttribute('aria-invalid')).toBe('true')
    expect(q('[data-key="name"]')!.getAttribute('aria-invalid')).toBe('true')
    expect(text()).toContain('Enter an email address.')
    expect(posts()).toEqual([])
    await r.unmount()
  })

  it('sends the values, the stamp and the honeypot before the files', async () => {
    const r = await open()
    await fill({ subject: 'Printer shows E04', name: 'Mara', email: 'mara@example.ch' })
    const input = q<HTMLInputElement>('[data-key="attachments-input"]')!
    const photo = new File(['png'], 'photo.png', { type: 'image/png' })
    Object.defineProperty(input, 'files', { value: [photo], configurable: true })
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(text()).toContain('photo.png')
    await send()
    await waitFor(() => posts().length === 1, 'the submission')
    const body = posts()[0].body as FormData
    expect(posts()[0].path).toBe('/api/v1/forms/fl_token/submit')
    const entries = [...body.entries()]
    expect(entries.map(([k]) => k)).toEqual(['stamp', 'website', 'subject', 'name', 'email', 'files'])
    expect(body.get('stamp')).toBe(FORM.stamp)
    expect(body.get('website')).toBe('')
    expect((body.get('files') as File).name).toBe('photo.png')
    await r.unmount()
  })

  it('refuses a file of another type before sending', async () => {
    const r = await open()
    await fill({ subject: 'x', name: 'Mara', email: 'mara@example.ch' })
    const input = q<HTMLInputElement>('[data-key="attachments-input"]')!
    Object.defineProperty(input, 'files', { value: [new File(['<svg/>'], 'logo.svg')], configurable: true })
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    await send()
    await waitFor(() => text().includes('“logo.svg” can’t be attached.'), 'the error')
    expect(posts()).toEqual([])
    await r.unmount()
  })

  it('shows the request page’s link once, to keep', async () => {
    const r = await open()
    await fill({ subject: 'Printer shows E04', name: 'Mara', email: 'mara@example.ch' })
    await send()
    await waitFor(() => !!q('[data-sent-link]'), 'the link')
    expect(q('h1')!.textContent).toBe('Request sent')
    expect(text()).toContain('Thanks, we got it.')
    expect(q<HTMLInputElement>('[data-sent-link-value]')!.value).toBe(sent.pageLink)
    expect(text()).toContain('Copy link')
    await r.unmount()
  })

  it('offers the desk’s address after sending as a link, never a script', async () => {
    answer = (c) => (c.method === 'GET' ? ok(FORM) : [201, { ...sent, redirectUrl: 'https://example.ch/thanks' }])
    const r = await open()
    await fill({ subject: 'x', name: 'Mara', email: 'mara@example.ch' })
    await send()
    await waitFor(() => !!q('[data-sent-link]'), 'sent')
    expect(q<HTMLAnchorElement>('a[href="https://example.ch/thanks"]')!.textContent).toContain('Continue')
    await r.unmount()
    answer = (c) => (c.method === 'GET' ? ok(FORM) : [201, { ...sent, redirectUrl: 'javascript:alert(1)' }])
    const r2 = await open()
    await fill({ subject: 'x', name: 'Mara', email: 'mara@example.ch' })
    await send()
    await waitFor(() => !!q('[data-sent-link]'), 'sent')
    expect(q('a[href^="javascript"]')).toBeNull()
    await r2.unmount()
  })

  it('says to check the email when the form needs a confirmation (202)', async () => {
    answer = (c) => (c.method === 'GET' ? ok({ ...FORM, confirmEmail: true }) : [202, { confirmation: '', redirectUrl: '', pageLink: '', emailed: true, confirmEmail: true }])
    const r = await open()
    await fill({ subject: 'x', name: 'Mara', email: 'mara@example.ch' })
    await send()
    await waitFor(() => !!q('[data-sent-confirm]'), 'check your email')
    expect(q('h1')!.textContent).toBe('Check your email')
    expect(text()).toContain('mara@example.ch')
    expect(q('[data-sent-link]')).toBeNull()
    await r.unmount()
  })

  it('names the field the server refused', async () => {
    answer = (c) => (c.method === 'GET' ? ok(FORM) : [400, { error: { code: 'invalid_input', message: 'device: must be one of the field’s options' } }])
    const r = await open()
    await fill({ subject: 'x', name: 'Mara', email: 'mara@example.ch' })
    await send()
    await waitFor(() => q('[data-key="device"]')?.getAttribute('aria-invalid') === 'true', 'the field error')
    expect(text()).toContain('Check this field.')
    await r.unmount()
  })

  it.each([
    ['confirmation_unavailable', 409, 'This form needs email confirmation, which this server can’t send.'],
    ['rate_limited', 429, 'Too many attempts. Try again later.'],
    ['form_unavailable', 409, 'This form can’t take requests right now.'],
  ])('says %s in words', async (code, status, words) => {
    answer = (c) => (c.method === 'GET' ? ok(FORM) : [status, { error: { code, message: 'English detail' } }])
    const r = await open()
    await fill({ subject: 'x', name: 'Mara', email: 'mara@example.ch' })
    await send()
    await waitFor(() => text().includes(words), words)
    expect(text()).not.toContain('English detail')
    await r.unmount()
  })

  it('gets a fresh stamp and sends once more when the form was open too long', async () => {
    let n = 0
    answer = (c) => {
      if (c.method === 'GET') return ok({ ...FORM, stamp: `stamp-${n++}` })
      return (c.body as FormData).get('stamp') === 'stamp-0' ? [400, { error: { code: 'form_expired', message: '' } }] : [201, sent]
    }
    const r = await open()
    await fill({ subject: 'x', name: 'Mara', email: 'mara@example.ch' })
    later()
    // The fresh stamp waits out the minimum fill time too: let it pass at once.
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void) => { fn(); return 0 }) as unknown as typeof setTimeout)
    await click(q('[data-form-send]')!)
    await waitFor(() => !!q('[data-sent-link]'), 'sent')
    expect(posts().map((c) => (c.body as FormData).get('stamp'))).toEqual(['stamp-0', 'stamp-1'])
    vi.mocked(setTimeout).mockRestore()
    await r.unmount()
  })

  it('says a revoked form is no longer available', async () => {
    answer = () => [404, { error: { code: 'form_invalid', message: '' } }]
    const r = await render(<FormPageScreen path="/f/fl_gone" search="" hash="" />)
    await waitFor(() => text().includes('This form is no longer available.'), 'gone')
    expect(q('[data-request-form]')).toBeNull()
    await r.unmount()
  })
})

describe('the confirmation page', () => {
  const confirmPage = (hash: string) => render(<FormPageScreen path="/f/confirm" search="" hash={hash} />)

  it('sends nothing on load, and confirms only on the button', async () => {
    answer = () => [201, sent]
    const r = await confirmPage('#otq_secret')
    expect(q('[data-confirm-button]')).not.toBeNull()
    expect(calls).toEqual([])
    await click(q('[data-confirm-button]')!)
    await waitFor(() => !!q('[data-sent-link]'), 'the request')
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /api/v1/forms/confirm'])
    expect(JSON.parse(String(calls[0].body))).toEqual({ secret: 'otq_secret' })
    await r.unmount()
  })

  it('says the request was emailed when it was', async () => {
    answer = () => [201, { ...sent, pageLink: '', emailed: true }]
    const r = await confirmPage('#otq_secret')
    await click(q('[data-confirm-button]')!)
    await waitFor(() => !!q('[data-sent-emailed]'), 'emailed')
    expect(q('[data-sent-link]')).toBeNull()
    await r.unmount()
  })

  it('says a used or expired link in words', async () => {
    answer = () => [404, { error: { code: 'confirmation_invalid', message: '' } }]
    const r = await confirmPage('#otq_used')
    await click(q('[data-confirm-button]')!)
    await waitFor(() => text().includes('This confirmation link has expired or was already used.'), 'invalid')
    await r.unmount()
  })

  it('without a secret there is nothing to confirm', async () => {
    const r = await confirmPage('')
    expect(q('[data-confirm-button]')).toBeNull()
    expect(text()).toContain('This confirmation link has expired or was already used.')
    expect(calls).toEqual([])
    await r.unmount()
  })
})

describe('the submission body', () => {
  it('puts every value before the first file', () => {
    const body = submissionBody({ honeypot: 'website', stamp: 's' }, { subject: 'a', name: 'M', email: 'm@x.ch', empty: '' }, '', [new File(['x'], 'a.pdf'), new File(['y'], 'b.png')])
    expect([...body.keys()]).toEqual(['stamp', 'website', 'subject', 'name', 'email', 'files', 'files'])
  })

  it('reads the token from the address', () => {
    expect(formToken('/f/fl_AbC-_1')).toBe('fl_AbC-_1')
    expect(formToken('/f/')).toBe('')
    expect(formToken('/f/a/b')).toBe('')
  })
})
