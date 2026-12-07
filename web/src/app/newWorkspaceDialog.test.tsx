// @vitest-environment happy-dom
// New workspace: a failed create ends the wait and shows why; one press, one request.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { ApiError } from '../lib/api'
import { workspaceApi } from '../lib/workspaceApi'
import { render, type, waitFor } from '../ui/test-utils'
import { NewWorkspaceForm } from './NewWorkspaceDialog'

afterEach(() => vi.restoreAllMocks())

describe('New workspace', () => {
  it('a refused create re-enables Create and shows the reason', async () => {
    let refuse = () => {}
    const create = vi.spyOn(workspaceApi, 'create').mockImplementation(() => new Promise((_, reject) => {
      refuse = () => reject(new ApiError(409, 'name_taken', 'a workspace with that name exists'))
    }))
    let done = false
    const r = await render(<NewWorkspaceForm onDone={() => { done = true }} />)
    const form = document.querySelector('[data-testid="new-workspace"] form') as HTMLFormElement
    const submit = () => form.querySelector('button[type="submit"]') as HTMLButtonElement
    await type(form.querySelector('input') as HTMLInputElement, 'Family')
    // Pressed twice before the server answers: one request, Create waiting meanwhile.
    await act(async () => { form.requestSubmit() })
    expect(submit().disabled).toBe(true)
    await act(async () => { form.requestSubmit() })
    await act(async () => { refuse() })
    await waitFor(() => (form.textContent ?? '').includes('a workspace with that name exists'), 'the error')
    expect(create).toHaveBeenCalledTimes(1)
    expect(submit().disabled).toBe(false)
    expect(done).toBe(false)
    await r.unmount()
  })
})
