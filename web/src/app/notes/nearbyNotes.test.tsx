// @vitest-environment happy-dom
// Nearby under an open note (notes-assistant D4): the related note is listed and opens.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useDatabase } from '../../lib/db'
import { createNote } from '../../lib/noteOps'
import { resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { click, flush, render, waitFor } from '../../ui/test-utils'
import { NearbyNotes } from './NearbyNotes'

let run = 0
beforeEach(() => {
  useDatabase(`nearby-${run++}`)
  resetDeviceId()
  setCurrentUserId('u-me')
  history.replaceState(null, '', '/notes')
})
afterEach(() => { document.body.innerHTML = '' })

describe('Nearby', () => {
  it('lists the note sharing distinctive words, which opens when picked', async () => {
    const a = await createNote({ description: 'terracotta tiles grout' })
    const b = await createNote({ title: 'Floor', description: 'grout for the terracotta floor' })
    for (let i = 0; i < 6; i++) await createNote({ description: `groceries list ${i} with bread` })
    const { container } = await render(<NearbyNotes noteId={a} />)
    await waitFor(() => !!container.querySelector(`[data-nearby-note="${b}"]`), 'the nearby note')
    expect(container.querySelector('h2')!.textContent).toBe('Nearby')
    await click(container.querySelector(`[data-nearby-note="${b}"]`)!)
    expect(location.pathname).toBe(`/notes/${b}`)
  })

  it('draws nothing when no note is near', async () => {
    const a = await createNote({ description: 'something unique here' })
    await createNote({ description: 'entirely different words' })
    await createNote({ description: 'yet another topic' })
    const { container } = await render(<NearbyNotes noteId={a} />)
    await flush()
    expect(container.querySelector('[data-nearby-notes]')).toBeNull()
  })
})
