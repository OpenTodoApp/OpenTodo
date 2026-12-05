// @vitest-environment happy-dom
// The Desk dialog, the form builder and the share dialog (OpenSpec change
// desk-forms, design D3, D4, D7): desk mode for the owner and admins with the
// refusal reasons, forms for editors, publishing for the owner and admins, and
// "Desk…" in the project menu.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createForm, fieldsOf, setProjectDesk } from '../../lib/desk'
import { createProject, resetDeviceId } from '../../lib/ops'
import { setOutgoingEmail } from '../../lib/outgoingEmail'
import { setCurrentUserId } from '../../lib/sharing'
import type { Form, Project, ProjectRole } from '../../lib/types'
import { click, flush, render, type, waitFor } from '../../ui/test-utils'
import { projectMenuGroups } from '../menus/projectMenu'
import { DeskDialog } from './DeskDialog'
import FormBuilder, { draftError, draftPatch, type Draft } from './FormBuilder'
import FormShareDialog from './FormShareDialog'

let n = 0
beforeEach(async () => {
  useDatabase(`desk-ui-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u-me')
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

/** Answer the server: `answer` gives [status, body] for a method and path. */
function serve(answer: (method: string, path: string) => [number, unknown] | undefined) {
  const calls: string[] = []
  vi.stubGlobal('fetch', (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = init?.method ?? 'GET'
    const path = new URL(url, 'http://test.invalid').pathname
    calls.push(`${method} ${path}`)
    const [status, body] = answer(method, path) ?? [500, { error: { code: 'internal', message: 'unexpected' } }]
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch)
  return calls
}
const desksOn = (on: boolean) => (method: string, path: string): [number, unknown] | undefined =>
  method === 'GET' && path === '/api/v1/settings/desks' ? [200, { enabled: on }] : undefined

async function project(desk = false): Promise<Project> {
  const id = await createProject({ name: 'Support' })
  if (desk) await setProjectDesk(id, true)
  return (await db.projects.get(id))!
}
const dialog = (p: Project, role: ProjectRole = 'owner') => render(<DeskDialog project={p} role={role} onClose={() => {}} />)
const switchEl = () => document.querySelector<HTMLButtonElement>('[data-testid="desk-dialog"] [role="switch"]')

describe('"Desk…" in the project menu', () => {
  const item = (p: Partial<Project>, role: ProjectRole) => projectMenuGroups({ id: 'p', name: 'S', ...p } as Project, { role, shared: role !== 'owner', targets: [], subCount: 0, openTasks: 0 }, { rename: () => {}, desk: () => {} })
    .flatMap((g) => g.items).find((i) => i.id === 'desk')
  it('the owner and admins always; editors and viewers once the project is a desk', () => {
    expect(item({}, 'owner')).toBeDefined()
    expect(item({}, 'admin')).toBeDefined()
    expect(item({}, 'editor')).toBeUndefined()
    expect(item({ desk: true }, 'editor')).toBeDefined()
    expect(item({ desk: true }, 'viewer')).toBeDefined()
  })
})

describe('desk mode', () => {
  it('the owner turns it on with one op, and forms are offered', async () => {
    serve(desksOn(true))
    const p = await project()
    const r = await dialog(p)
    await waitFor(() => !!switchEl(), 'the switch')
    expect(document.querySelector('[data-desk-forms]')).toBeNull()
    await click(switchEl()!)
    await waitFor(async () => (await db.projects.get(p.id))?.desk === true, 'desk on')
    await r.unmount()
  })

  it('with the owner switch off it says why and can’t be turned on', async () => {
    serve(desksOn(false))
    const r = await dialog(await project())
    await waitFor(() => !!switchEl()?.disabled, 'the switch disabled')
    expect(document.body.textContent).toContain('The server owner hasn’t turned on service desks.')
    await r.unmount()
  })

  it('on an end-to-end encrypted account it says the server must read requests', async () => {
    const e2ee = await import('../../lib/e2ee')
    const spy = vi.spyOn(e2ee, 'isEnabled').mockResolvedValue(true)
    serve(desksOn(true))
    const r = await dialog(await project())
    await waitFor(() => !!switchEl()?.disabled, 'the switch disabled')
    expect(document.body.textContent).toContain('the server must read requests'.replace('the', 'The'))
    spy.mockRestore()
    await r.unmount()
  })

  it('an editor of a desk adds forms but has no switch and no Share', async () => {
    serve(desksOn(true))
    const p = await project(true)
    await createForm(p.id, 'Hardware problem', [])
    const r = await dialog((await db.projects.get(p.id))!, 'editor')
    await waitFor(() => !!document.querySelector('[data-desk-form]'), 'the form row')
    expect(switchEl()).toBeNull()
    expect(document.querySelector('[data-form-share]')).toBeNull()
    await click(document.querySelector('[data-form-new]')!)
    await waitFor(async () => (await db.forms.count()) === 2, 'a second form')
    await waitFor(() => !!document.querySelector('[data-testid="form-builder"]'), 'the builder opens')
    await r.unmount()
  })

  it('a viewer sees the forms without New form', async () => {
    serve(desksOn(true))
    const p = await project(true)
    await createForm(p.id, 'Hardware problem', [])
    const r = await dialog((await db.projects.get(p.id))!, 'viewer')
    await waitFor(() => !!document.querySelector('[data-desk-form]'), 'the form row')
    expect(document.querySelector('[data-form-new]')).toBeNull()
    await r.unmount()
  })
})

describe('the form builder', () => {
  const form = { id: 'f', name: 'Bug', fields: [{ key: 'subject', target: 'title', label: 'Subject', required: true }], presets: null, confirmation: '', redirect_url: '', origins: [] } as unknown as Form
  const draft = (d: Partial<Draft>): Draft => ({ name: 'Bug', fields: fieldsOf(form), confirmation: '', redirect_url: '', presets: {}, confirm_email: false, attachments: false, ...d })

  it('checks a name, labels and the address after sending', () => {
    expect(draftError(draft({}))).toBeNull()
    expect(draftError(draft({ name: ' ' }))).toBe('A form needs a name.')
    expect(draftError(draft({ fields: [{ key: 'a', target: 'title', label: ' ', required: true }] }))).toBe('Every field needs a label.')
    expect(draftError(draft({ redirect_url: 'javascript:x' }))).toContain('https://')
  })

  it('writes only what changed, and never the owner’s parts for an editor', () => {
    expect(draftPatch(form, draft({}), true)).toEqual({})
    expect(draftPatch(form, draft({ name: 'Bugs ' }), false)).toEqual({ name: 'Bugs' })
    expect(draftPatch(form, draft({ redirect_url: 'https://a.ch', presets: { priority: 1 } }), false)).toEqual({})
    expect(draftPatch(form, draft({ redirect_url: 'https://a.ch', presets: { priority: 1 } }), true)).toEqual({ redirect_url: 'https://a.ch', presets: { priority: 1 } })
    // The email confirmation is any editor's; whether strangers upload files is the owner's and admins' (D4).
    expect(draftPatch(form, draft({ confirm_email: true, attachments: true }), false)).toEqual({ confirm_email: true })
    expect(draftPatch(form, draft({ confirm_email: true, attachments: true }), true)).toEqual({ confirm_email: true, attachments: true })
  })

  it('a new form confirms its requesters’ email when the server can send mail', async () => {
    serve(desksOn(true))
    setOutgoingEmail(true)
    const p = await project(true)
    const r = await dialog((await db.projects.get(p.id))!)
    await waitFor(() => !!document.querySelector('[data-form-new]'), 'New form')
    await click(document.querySelector('[data-form-new]')!)
    await waitFor(async () => (await db.forms.count()) === 1, 'the form')
    expect((await db.forms.toArray())[0].confirm_email).toBe(true)
    await r.unmount()
    setOutgoingEmail(false)
    expect((await db.forms.get(await createForm(p.id, 'Kiosk', [])))!.confirm_email).toBe(false)
  })

  it('the email confirmation switch says why it is off without outgoing email, and saves', async () => {
    const p = await project(true)
    const id = await createForm(p.id, 'Hardware problem', [])
    setOutgoingEmail(false)
    let r = await render(<FormBuilder form={(await db.forms.get(id))!} project={p} role="editor" onClose={() => {}} />)
    const sw = () => document.querySelector<HTMLButtonElement>('[data-form-confirm-email] [role="switch"]')!
    expect(sw().disabled).toBe(true)
    expect(document.querySelector('[data-form-confirm-email]')!.textContent).toContain('This server can’t send email.')
    expect(document.querySelector('[data-form-attachments]')).toBeNull()
    await r.unmount()
    setOutgoingEmail(true)
    r = await render(<FormBuilder form={(await db.forms.get(id))!} project={p} role="owner" onClose={() => {}} />)
    expect(sw().disabled).toBe(false)
    expect(document.querySelector('[data-form-confirm-email]')!.textContent).not.toContain('can’t send email')
    expect(document.querySelector('[data-form-attachments] [role="switch"]')).not.toBeNull()
    await click(sw())
    await click(document.querySelector('[data-form-save]')!)
    await waitFor(async () => (await db.forms.get(id))?.confirm_email === true, 'saved')
    await r.unmount()
    setOutgoingEmail(false)
  })

  it('adds a field, previews it and saves the list', async () => {
    const p = await project(true)
    const id = await createForm(p.id, 'Hardware problem', [])
    const r = await render(<FormBuilder form={(await db.forms.get(id))!} project={p} role="owner" onClose={() => {}} />)
    await click(document.querySelector('[data-form-add-field]') ?? document.querySelector('[aria-label="Add a field"]')!)
    await waitFor(() => [...document.querySelectorAll('[role="menuitem"]')].some((m) => m.textContent === 'Priority'), 'the targets')
    await click([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((m) => m.textContent === 'Priority')!)
    await waitFor(() => document.querySelectorAll('[data-form-field]').length === 3, 'the new field')
    expect(document.querySelector('[data-form-preview]')!.textContent).toContain('Priority')
    expect(document.querySelector('[data-form-presets]')).not.toBeNull()
    await click(document.querySelector('[data-form-save]')!)
    await waitFor(async () => fieldsOf(await db.forms.get(id)).length === 3, 'saved')
    expect(fieldsOf(await db.forms.get(id))[2]).toMatchObject({ key: 'priority', target: 'priority', label: 'Priority' })
    await r.unmount()
  })

  it('an editor gets no redirect and no presets; the title field can’t be removed', async () => {
    const p = await project(true)
    const id = await createForm(p.id, 'Hardware problem', [])
    const r = await render(<FormBuilder form={(await db.forms.get(id))!} project={p} role="editor" onClose={() => {}} />)
    expect(document.querySelector('[data-form-presets]')).toBeNull()
    expect(document.querySelector('[data-form-redirect]')).toBeNull()
    const title = document.querySelector('[data-form-field="subject"]')!
    expect(title.querySelector('[aria-label="Remove field"]')).toBeNull()
    await type(document.querySelector<HTMLInputElement>('[data-form-name]')!, 'Hardware problem 2 ')
    await click(document.querySelector('[data-form-save]')!)
    await waitFor(async () => (await db.forms.get(id))?.name === 'Hardware problem 2', 'renamed')
    await r.unmount()
  })
})

describe('sharing a form', () => {
  const linkPath = '/api/v1/forms/f1/link'
  const form = { id: 'f1', name: 'Hardware problem', origins: [] } as unknown as Form

  it('creates the link once, with the embed snippet and the QR code', async () => {
    const calls = serve((method, path) => {
      if (path !== linkPath) return undefined
      if (method === 'GET') return [404, { error: { code: 'not_found', message: 'this form has no active link' } }]
      if (method === 'POST') return [201, { id: 'l1', formId: 'f1', createdAt: 1, lastUsedAt: null, link: 'https://todo.example/f/fl_secret' }]
      return undefined
    })
    const r = await render(<FormShareDialog form={form} onClose={() => {}} />)
    await waitFor(() => !!document.querySelector<HTMLButtonElement>('[data-form-link-create]:not([disabled])'), 'Create link')
    expect(document.querySelector('[data-form-revoke]')).toBeNull()
    await click(document.querySelector('[data-form-link-create]')!)
    await waitFor(() => document.querySelector<HTMLInputElement>('[data-form-link-value]')?.value === 'https://todo.example/f/fl_secret', 'the link')
    expect(document.querySelector<HTMLTextAreaElement>('[data-form-embed]')!.value).toContain('https://todo.example/f/fl_secret?embed=1')
    await waitFor(() => !!document.querySelector('[data-form-qr] svg[role="img"]'), 'the QR code')
    expect(calls).toContain(`POST ${linkPath}`)
    await r.unmount()
  })

  it('a live link shows when it was made and can be revoked', async () => {
    const calls = serve((method, path) => {
      if (path !== linkPath) return undefined
      if (method === 'GET') return [200, { id: 'l1', formId: 'f1', createdAt: Date.UTC(2026, 11, 1), lastUsedAt: null }]
      if (method === 'DELETE') return [204, null]
      return undefined
    })
    const r = await render(<FormShareDialog form={form} onClose={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-form-link-live]'), 'the live link')
    expect(document.querySelector('[data-form-link-create]')!.textContent).toBe('Copy a new link')
    await click(document.querySelector('[data-form-revoke]')!)
    await waitFor(() => !document.querySelector('[data-form-revoke]'), 'revoked')
    expect(calls).toContain(`DELETE ${linkPath}`)
    await r.unmount()
  })

  it('allowed sites are written as origins; a bad one is refused', async () => {
    serve((_method, path) => (path === linkPath ? [404, { error: { code: 'not_found', message: '' } }] : undefined))
    const p = await project(true)
    const id = await createForm(p.id, 'Hardware problem', [])
    const r = await render(<FormShareDialog form={(await db.forms.get(id))!} onClose={() => {}} />)
    const field = document.querySelector<HTMLTextAreaElement>('[data-form-origins]')!
    await type(field, 'example.ch')
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    await flush()
    await waitFor(() => (document.body.textContent ?? '').includes('is not a website address'), 'the error')
    await type(field, 'https://example.ch/contact')
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    await waitFor(async () => (await db.forms.get(id))?.origins?.[0] === 'https://example.ch', 'the origin')
    await r.unmount()
  })
})
