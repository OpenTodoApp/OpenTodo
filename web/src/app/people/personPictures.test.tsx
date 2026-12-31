// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { resetDeviceId } from '../../lib/ops'
import { createPerson, updatePerson } from '../../lib/personActions'
import { setCurrentUserId } from '../../lib/sharing'
import { click, render, waitFor } from '../../ui/test-utils'
import { PersonFace } from './PersonFace'
import { PersonForm } from './PersonForm'

// person-pictures 3.2, 3.3: the form's Photo and Top picture rows, and the photo in a face.
const PHOTO = 'data:image/webp;base64,UklGRg=='
vi.mock('../../lib/personPictures', async (actual) => ({
  ...(await actual<typeof import('../../lib/personPictures')>()),
  personPicture: vi.fn(async (_f: Blob, kind: string) => (kind === 'photo' ? PHOTO : 'data:image/jpeg;base64,/9j/4AAQ')),
}))

let n = 0
beforeEach(async () => {
  useDatabase(`person-pictures-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
})
const add = async (name: string) => (await db.people.get((await createPerson({ name, nickname: '', ways: [], about: '', remember: '' })).id))!

function choose(input: HTMLInputElement) {
  Object.defineProperty(input, 'files', { value: [new File(['x'], 'face.jpg', { type: 'image/jpeg' })], configurable: true })
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('Pictures of a person', () => {
  it('adds a photo and a top picture on Save', async () => {
    const marta = await add('Marta Rossi')
    const r = await render(<PersonForm person={marta} onClose={() => {}} />)
    const at = <T extends Element>(q: string) => document.querySelector<T>(q)!
    expect(at('[data-person-picture="photo"] button')?.textContent).toBe('Add')
    choose(at<HTMLInputElement>('[data-person-picture="photo"] input[type=file]'))
    choose(at<HTMLInputElement>('[data-person-picture="cover"] input[type=file]'))
    await waitFor(() => at('[data-person-picture="photo"] button')?.textContent === 'Change', 'photo shown')
    await waitFor(() => !!at('[data-person-picture="cover"] img'), 'cover shown')
    expect((await db.people.get(marta.id))!.photo ?? '').toBe('')
    at<HTMLFormElement>('form').requestSubmit()
    await waitFor(async () => (await db.people.get(marta.id))!.photo === PHOTO, 'saved')
    expect((await db.people.get(marta.id))!.cover).toBe('data:image/jpeg;base64,/9j/4AAQ')
    await r.unmount()
  })

  it('removes the top picture and leaves the photo alone', async () => {
    const marta = await add('Marta Rossi')
    await updatePerson(marta, { name: 'Marta Rossi', nickname: '', ways: [], about: '', remember: '', photo: PHOTO, cover: PHOTO })
    const saved = (await db.people.get(marta.id))!
    const r = await render(<PersonForm person={saved} onClose={() => {}} />)
    const at = <T extends Element>(q: string) => document.querySelector<T>(q)!
    await click(at('[data-person-picture="cover"] [aria-label^="Remove"]'))
    at<HTMLFormElement>('form').requestSubmit()
    await waitFor(async () => (await db.people.get(marta.id))!.cover === '', 'removed')
    expect((await db.people.get(marta.id))!.photo).toBe(PHOTO)
    await r.unmount()
  })

  it('draws the photo in the face, and initials without one or for what is not a picture', async () => {
    const r = await render(<><PersonFace person={{ id: 'a', name: 'Ada', photo: PHOTO }} /><PersonFace person={{ id: 'b', name: 'Ben', photo: 'https://example.org/b.jpg' }} /></>)
    const imgs = [...r.container.querySelectorAll('img')]
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual([PHOTO])
    await r.unmount()
  })

  it('never writes a picture that is not one', async () => {
    const marta = await add('Marta Rossi')
    await updatePerson(marta, { name: 'Marta Rossi', nickname: '', ways: [], about: '', remember: '', photo: 'data:image/svg+xml;base64,PHN2Zz4=' })
    expect((await db.people.get(marta.id))!.photo ?? '').toBe('')
  })
})
