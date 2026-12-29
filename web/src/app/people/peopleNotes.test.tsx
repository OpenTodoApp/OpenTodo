// @vitest-environment happy-dom
// People in notes (OpenSpec change people-in-notes): a rendered link follows the
// person and the People switch, `[[` offers people, and a person's page ends with
// the notes about them, a shared project's one without Link.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { connectedNow, resetLinkIndex } from '../../lib/noteLinks'
import { createNote } from '../../lib/noteOps'
import { createProject, mutate, resetDeviceId } from '../../lib/ops'
import { mergePeople } from '../../lib/peopleMergeActions'
import { createPerson, deletePerson } from '../../lib/personActions'
import { setPeopleOn } from '../../lib/peoplePrefs'
import { setCurrentUserId } from '../../lib/sharing'
import { click, flush, render, waitFor } from '../../ui/test-utils'
import { Markdown } from '../Markdown'
import NotesEditor, { noteViewOf } from '../NotesEditor'
import { membership, ME } from '../task-detail/taskDetail.testkit'
import PeopleScreen from './PeopleScreen'

let n = 0
beforeEach(async () => {
  useDatabase(`people-notes-${Date.now()}-${n++}`)
  resetDeviceId()
  localStorage.clear()
  await setCurrentUserId(ME)
  await setPeopleOn(true)
})
afterEach(() => { resetLinkIndex(); vi.unstubAllGlobals() })
const add = async (name: string) => (await db.people.get((await createPerson({ name, nickname: '', ways: [], about: '', remember: '' })).id))!

describe('a link to a person', () => {
  it('reads the current name, and plain text while People is off or once they are deleted', async () => {
    const ada = await add('Ada Rossi')
    const r = await render(<Markdown source={`Lunch with [Ada](?person=${ada.id})`} />)
    const chip = () => r.container.querySelector<HTMLElement>('.note-ref[data-ref="person"]')
    await waitFor(() => chip()?.textContent === 'Ada Rossi', 'the current name')
    expect(chip()!.dataset.refState).toBe('live')
    await mutate('person', ada.id, { name: 'Ada Rossi Bianchi' })
    await waitFor(() => chip()?.textContent === 'Ada Rossi Bianchi', 'the new name')
    await click(chip()!)
    expect(location.pathname).toBe(`/people/${ada.id}`)
    await setPeopleOn(false)
    await waitFor(() => chip()?.dataset.refState === 'muted', 'muted while off')
    expect(chip()!.textContent).toBe('Ada')
    expect(r.container.querySelector('a')).toBeNull()
    await setPeopleOn(true)
    await waitFor(() => chip()?.dataset.refState === 'live', 'back')
    await deletePerson(ada)
    await waitFor(() => chip()?.dataset.refState === 'muted', 'muted once deleted')
    await r.unmount()
  })
})

describe('the [[ picker', () => {
  const people = async (projectId: string | null) => {
    const id = await createNote({ title: 'Lunch', description: '', project_id: projectId })
    const r = await render(<NotesEditor note={{ entity: 'note', id, project_id: projectId }} readOnly={false} />)
    const el = () => r.container.querySelector<HTMLElement>('.notes-editor[contenteditable]')
    await waitFor(() => !!el(), 'the editor')
    const v = noteViewOf(el()!)!
    v.focus()
    await flush()
    for (const ch of '[[ada') {
      const { from, to } = v.state.selection
      if (!v.someProp('handleTextInput', (f) => f(v, from, to, ch, () => v.state.tr.insertText(ch, from, to)))) v.dispatch(v.state.tr.insertText(ch, from, to))
      await flush(0)
    }
    await waitFor(() => !!document.querySelector('[role="listbox"][data-suggest="link"]'), 'the picker')
    const found = document.querySelectorAll('[data-link-option="person"]').length
    await r.unmount()
    return found
  }

  it('offers people in a note of one\'s own, never in a shared project', async () => {
    // A shared note says who is writing in it.
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    await add('Ada Rossi')
    const shared = await createProject({ name: 'Flat' })
    await membership(shared, ME, 'u2')
    expect(await people(null)).toBe(1)
    expect(await people(shared)).toBe(0)
  })
})

describe('the notes on a person\'s page', () => {
  it('lists links and mentions, and links a mention', async () => {
    const ada = await add('Ada Rossi')
    const lunch = await createNote({ title: 'Lunch in May', description: `With [Ada](?person=${ada.id})` })
    const trip = await createNote({ title: 'Trip', description: 'Ask Ada Rossi about trains' })
    const shared = await createProject({ name: 'Flat' })
    await membership(shared, ME, 'u2')
    const flat = await createNote({ title: 'Rent', description: 'Ada Rossi pays in June', project_id: shared })
    const r = await render(<PeopleScreen id={ada.id} />)
    const has = (sel: string) => r.container.querySelector<HTMLElement>(sel)
    await waitFor(() => !!has(`[data-linked-ref="note:${lunch}"]`), 'the linked note', 5000)
    expect(has('[data-linked-references] [data-connections-open]')).toBeNull()
    await waitFor(() => !!has('[data-unlinked-mentions]'), 'the mentions', 5000)
    await click(has('[data-unlinked-mentions] button')!)
    expect(has(`[data-unlinked-mention="note:${flat}"]`)).not.toBeNull()
    expect(has(`[data-unlinked-mention="note:${flat}"] [data-mention-link]`)).toBeNull()
    await click(has(`[data-unlinked-mention="note:${trip}"] [data-mention-link]`)!)
    await waitFor(async () => ((await db.notes.get(trip))?.description ?? '').includes(`[Ada Rossi](?person=${ada.id})`), 'the link', 5000)
    await waitFor(() => !!has(`[data-linked-ref="note:${trip}"]`), 'it moved to Linked references', 5000)
    await r.unmount()
  })

  it('shows neither for somebody nobody wrote about', async () => {
    const bo = await add('Bo Ek')
    const trains = await createNote({ title: 'Trains' })
    const trip = await createNote({ title: 'Trip', description: `[Trains](?note=${trains})` })
    const r = await render(<PeopleScreen id={bo.id} />)
    await waitFor(() => !!r.container.querySelector('[data-person-page]'), 'the page')
    await waitFor(() => connectedNow('note', trip), 'the links read', 5000)
    expect(r.container.querySelector('.linked-refs')).toBeNull()
    await r.unmount()
  })
})

// people-merge D3
it('a link to somebody merged leads to who they are now, on whose page the note is listed', async () => {
  const [marta, twin] = [await add('Marta Ferri'), await add('Marta F.')]
  await createNote({ title: 'Studio', description: `Ask [Marta](?person=${twin.id})`, project_id: null })
  await mergePeople(marta, twin)
  const link = await render(<Markdown source={`[x](?person=${twin.id})`} />)
  await waitFor(() => link.container.querySelector('.note-ref')?.textContent === 'Marta Ferri', 'her name now')
  await link.unmount()
  const page = await render(<PeopleScreen id={twin.id} />)
  await waitFor(() => !!page.container.querySelector(`[data-person-page="${marta.id}"]`), 'her page')
  await waitFor(() => !!page.container.textContent?.includes('Studio'), 'the note')
  await page.unmount()
})
