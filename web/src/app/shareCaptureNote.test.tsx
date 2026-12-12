// @vitest-environment happy-dom
// Capture as a note (OpenSpec change capture-to-note, D3): the capture screen offers
// Task or Note, remembers the choice, saves a note with the shared text and URL, and
// offers Task only when files come with the share.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import { parseShare } from '../lib/share'
import { render, waitFor } from '../ui/test-utils'
import { setPendingShare, SHARE_KIND_KEY, ShareCapture } from './ShareCapture'

let n = 0
beforeEach(() => {
  useDatabase(`share-note-${Date.now()}-${n++}`)
  resetDeviceId()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  vi.stubGlobal('close', () => {})
})
afterEach(() => {
  setPendingShare(null)
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const option = (name: string) => [...document.querySelectorAll<HTMLElement>('[data-share-kind] [role="radio"]')].find((b) => b.textContent === name)

describe('capture as a note', () => {
  it('saves a note titled as shared, with the text then the URL, and no task', async () => {
    setPendingShare(parseShare('?title=Oak%20shelves&text=the%20one%20with%20brackets&url=https://example.org/shelves'))
    const r = await render(<ShareCapture />)
    await waitFor(() => !!option('Note'), 'the Note choice')
    await act(async () => { option('Note')!.click() })
    const title = document.querySelector<HTMLInputElement>('[data-share-note-title]')!
    expect(title.value).toBe('Oak shelves')
    expect(localStorage.getItem(SHARE_KIND_KEY)).toBe('note')
    await act(async () => { (document.getElementById('share-capture') as HTMLFormElement).requestSubmit() })
    await waitFor(async () => (await db.notes.count()) === 1, 'the note')
    const [note] = await db.notes.toArray()
    expect(note.title).toBe('Oak shelves')
    expect(note.description).toBe('the one with brackets\n\nhttps://example.org/shelves')
    expect(await db.tasks.count()).toBe(0)
    await r.unmount()
  })

  it('opens on the last choice', async () => {
    localStorage.setItem(SHARE_KIND_KEY, 'note')
    setPendingShare(parseShare('?text=hello'))
    await render(<ShareCapture />)
    await waitFor(() => !!document.querySelector('[data-share-note-title]'), 'the note title field')
    expect(option('Note')!.getAttribute('aria-checked')).toBe('true')
  })

  it('a share with files offers Task only', async () => {
    localStorage.setItem(SHARE_KIND_KEY, 'note')
    setPendingShare(parseShare('?title=photo'), { mode: 'extension' })
    await render(<ShareCapture />)
    await waitFor(() => !!document.getElementById('share-capture'), 'the capture form')
    expect(document.querySelector('[data-share-kind]')).toBeNull()
    expect(document.querySelector('[data-share-note-title]')).toBeNull()
  })
})
