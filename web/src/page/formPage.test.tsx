// @vitest-environment happy-dom
// The public form page (OpenSpec change desk-forms, task 3.5; GitHub issue #3012):
// /f/<token> draws the form and sends it, /f/confirm posts its secret only when pressed.
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { click, render, type, waitFor } from '../ui/test-utils'
import { FormPageScreen, type PublicForm } from './FormPageScreen'

const TOKEN = 'otf_abcdefghijklmnopqrstuv'
const form: PublicForm = {
  name: 'Hardware problem',
  fields: [
    { key: 'subject', label: 'Subject', required: true, kind: 'text' },
    { key: 'details', label: 'Details', kind: 'textarea' },
    { key: 'device', label: 'Device', kind: 'text' },
  ],
  attachments: false, files: null, confirmEmail: false, honeypot: 'website', stamp: '123.abc',
}

type Answer = { status: number; body: unknown } | 'network'
let answer: (method: string, path: string) => Answer
const sent: { method: string; path: string; body: unknown }[] = []

beforeEach(() => {
  sent.length = 0
  vi.stubGlobal('fetch', (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://test.invalid')
    const method = init?.method ?? 'GET'
    sent.push({ method, path: url.pathname, body: init?.body })
    expect(init?.credentials).toBe('omit')
    const a = answer(method, url.pathname)
    if (a === 'network') throw new TypeError('Failed to fetch')
    return new Response(JSON.stringify(a.body), { status: a.status, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch)
})
afterEach(() => vi.unstubAllGlobals())

const page = (search = '') => <FormPageScreen path={`/f/${TOKEN}`} search={search} hash="" />

describe('the form page', () => {
  it('draws the form from its link, not the task page', async () => {
    answer = () => ({ status: 200, body: form })
    const r = await render(page())
    await waitFor(() => !!r.container.querySelector('[data-request-form]'), 'the form')
    expect(sent[0]).toMatchObject({ method: 'GET', path: `/api/v1/forms/${TOKEN}` })
    expect(r.container.querySelector('h1')!.textContent).toBe('Hardware problem')
    expect([...r.container.querySelectorAll('label')].map((l) => l.textContent)).toEqual(['Subject *', 'Details', 'Device', 'Your name *', 'Your email *'])
    await r.unmount()
  })

  it('shows the form\'s look: logo, name, introduction and colour; embedded without logo and name (desk-form-look)', async () => {
    const accent = { input: '#c2410c', light: '#c2410c', dark: '#f0a070', on: '#ffffff' }
    answer = () => ({ status: 200, body: { ...form, logo: 7, brand: 'Studio Verdi', intro: 'We answer\nin a day.', accent } })
    let r = await render(page())
    await waitFor(() => !!r.container.querySelector('[data-request-form]'), 'the form')
    expect(r.container.querySelector<HTMLImageElement>('[data-form-logo]')!.getAttribute('src')).toBe(`/api/v1/forms/${TOKEN}/logo?v=7`)
    expect(r.container.querySelector('[data-form-brand]')!.textContent).toBe('Studio Verdi')
    expect(r.container.querySelector('[data-form-intro]')!.textContent).toBe('We answer\nin a day.')
    const main = r.container.querySelector<HTMLElement>('main')!
    expect(main.dataset.accent).toBe('custom')
    expect(main.style.getPropertyValue('--ot-al-accent')).toBe('#c2410c')
    await r.unmount()
    r = await render(page('?embed=1'))
    await waitFor(() => !!r.container.querySelector('[data-request-form]'), 'the embedded form')
    expect(r.container.querySelector('[data-form-brand]')).toBeNull()
    expect(r.container.querySelector('[data-form-intro]')).not.toBeNull()
    await r.unmount()
  })

  it('a revoked link says the form is no longer available', async () => {
    answer = () => ({ status: 404, body: { error: { code: 'form_invalid', message: 'form not found' } } })
    const r = await render(page())
    await waitFor(() => !!r.container.querySelector('h1'), 'the message')
    expect(r.container.querySelector('h1')!.textContent).toBe('This form is no longer available.')
    await r.unmount()
  })

  it('prefills a field from the query, sends the values and shows the confirmation and the page link once', async () => {
    answer = (m) => (m === 'POST'
      ? { status: 201, body: { confirmation: 'We are on it.', redirectUrl: '', pageLink: 'https://todo.example/t/abc/request', emailed: false, confirmEmail: false } }
      : { status: 200, body: form })
    const r = await render(page('?device=PR-204&embed=1'))
    await waitFor(() => !!r.container.querySelector('[data-request-form]'), 'the form')
    const inputs = r.container.querySelectorAll<HTMLInputElement>('input:not([type=hidden])')
    expect(inputs[1].value).toBe('PR-204')
    await type(inputs[0], 'Printer shows error E04')
    await type(r.container.querySelector<HTMLInputElement>('[data-form-name]')!, 'Ada')
    await type(r.container.querySelector<HTMLInputElement>('[data-form-email]')!, 'ada@example.com')
    await act(async () => { r.container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => !!r.container.querySelector('[data-form-sent]'), 'the confirmation')
    const post = sent.find((s) => s.method === 'POST')!
    expect(post.path).toBe(`/api/v1/forms/${TOKEN}/submit`)
    const body = post.body as FormData
    expect([...body.keys()]).toEqual(['stamp', 'website', 'name', 'email', 'subject', 'device'])
    expect(body.get('subject')).toBe('Printer shows error E04')
    expect(body.get('device')).toBe('PR-204')
    expect(body.get('website')).toBe('')
    expect(r.container.textContent).toContain('We are on it.')
    expect(r.container.querySelector<HTMLAnchorElement>('[data-form-page-link]')!.href).toBe('https://todo.example/t/abc/request')
    await r.unmount()
  })

  it('a stale form says to reload it', async () => {
    answer = (m) => (m === 'POST' ? { status: 400, body: { error: { code: 'form_expired', message: 'the form is out of date' } } } : { status: 200, body: form })
    const r = await render(page())
    await waitFor(() => !!r.container.querySelector('[data-request-form]'), 'the form')
    await act(async () => { r.container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => !!r.container.querySelector('[role=alert]'), 'the error')
    expect(r.container.querySelector('[role=alert]')!.textContent).toContain('The form is out of date. Reload it and send it again.')
    await r.unmount()
  })
})

describe('the confirmation link', () => {
  it('posts the secret only when the button is pressed, never on load', async () => {
    answer = () => ({ status: 201, body: { confirmation: '', redirectUrl: '', pageLink: '', emailed: true, confirmEmail: false } })
    const r = await render(<FormPageScreen path="/f/confirm" search="" hash="#s3cret" />)
    await waitFor(() => !!r.container.querySelector('[data-form-confirm-button]'), 'the button')
    expect(sent).toEqual([])
    await click(r.container.querySelector('[data-form-confirm-button]')!)
    await waitFor(() => !!r.container.querySelector('[data-form-sent]'), 'the confirmation')
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ method: 'POST', path: '/api/v1/forms/confirm', body: JSON.stringify({ secret: 's3cret' }) })
    expect(r.container.textContent).toContain('Thanks, we got your request.')
    await r.unmount()
  })

  it('a used link says so', async () => {
    answer = () => ({ status: 404, body: { error: { code: 'confirmation_invalid', message: 'x' } } })
    const r = await render(<FormPageScreen path="/f/confirm" search="" hash="#s3cret" />)
    await waitFor(() => !!r.container.querySelector('[data-form-confirm-button]'), 'the button')
    await click(r.container.querySelector('[data-form-confirm-button]')!)
    await waitFor(() => !!r.container.querySelector('[role=alert]'), 'the error')
    expect(r.container.textContent).toContain('This confirmation link has expired or was already used.')
    await r.unmount()
  })
})
